
import { auth, db } from "./firebase-config.js";

import {
  collection,
  addDoc,
  getDocs,
  doc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const ADMIN_EMAIL = "sapiens.digital.steam@gmail.com";
const conteudosRef = collection(db, "conteudos");

const formulario = document.getElementById("form-conteudo");
const lista = document.getElementById("lista-conteudos");
const loginForm = document.getElementById("login-form");
const painel = document.getElementById("painel-admin");
const areaLogin = document.getElementById("area-login");

const categorias = {
  projetos: "Projetos",
  eventos: "Eventos",
  premiacoes: "Premiações",
  "premiações": "Premiações",
  participacoes: "Participações",
  "participações": "Participações",
  viagens: "Viagens"
};

function ehAdministrador(user) {
  return Boolean(
    user &&
    user.email?.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    user.emailVerified === true
  );
}

// Campo opcional para fotografia
if (formulario && !document.getElementById("imagemUrl")) {
  const campoImagem = document.createElement("input");

  campoImagem.id = "imagemUrl";
  campoImagem.type = "url";
  campoImagem.placeholder = "Link da fotografia (opcional)";
  campoImagem.setAttribute("aria-label", "Link da fotografia");

  formulario.insertBefore(
    campoImagem,
    formulario.querySelector('button[type="submit"]')
  );
}

// Área da galeria
const secaoGaleria = document.getElementById("galeria");

let galeria = document.getElementById("galeria-conteudos");

if (secaoGaleria && !galeria) {
  galeria = document.createElement("div");
  galeria.id = "galeria-conteudos";
  galeria.className = "conteudos";
  secaoGaleria.appendChild(galeria);
}

// Controle de acesso e carregamento público
onAuthStateChanged(auth, async user => {
  if (user) {
    try {
      await reload(user);
    } catch (erro) {
      console.error("Erro ao atualizar usuário:", erro);
    }
  }

  const autorizado = ehAdministrador(user);

  if (painel) painel.hidden = !autorizado;
  if (areaLogin) areaLogin.hidden = autorizado;

  // IMPORTANTE: todos podem visualizar os conteúdos.
  // A permissão de editar continua exclusiva do administrador.
  await carregarConteudos();
});

// Login administrativo
if (loginForm) {
  loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const senha = document.getElementById("senha").value;

    try {
      const resultado = await signInWithEmailAndPassword(
        auth,
        email,
        senha
      );

      await reload(resultado.user);

      if (!ehAdministrador(resultado.user)) {
        await signOut(auth);

        alert(
          "Acesso não autorizado. Confira o e-mail e a confirmação da conta."
        );

        return;
      }

      alert("Acesso administrativo autorizado!");

      await carregarConteudos();

    } catch (erro) {
      console.error(erro);
      alert("Erro ao entrar: " + erro.message);
    }
  });
}

// Cadastro de conteúdo
if (formulario) {
  formulario.addEventListener("submit", async event => {
    event.preventDefault();

    if (!ehAdministrador(auth.currentUser)) {
      alert("Acesso não autorizado.");
      return;
    }

    const categoria = document.getElementById("categoria").value;
    const titulo = document.getElementById("titulo").value.trim();
    const descricao = document.getElementById("descricao").value.trim();
    const data = document.getElementById("data").value.trim();

    const imagemUrl =
      document.getElementById("imagemUrl")?.value.trim() || "";

    if (!titulo || !descricao) {
      alert("Preencha o título e a descrição.");
      return;
    }

    try {
      await addDoc(conteudosRef, {
        categoria,
        titulo,
        descricao,
        data,
        imagemUrl,
        criadoEm: new Date().toISOString()
      });

      formulario.reset();

      await carregarConteudos();

      alert("Conteúdo publicado com sucesso!");

    } catch (erro) {
      console.error(erro);
      alert("Erro ao publicar: " + erro.message);
    }
  });
}

// Cartão de conteúdo
function criarCartao(dados) {
  const card = document.createElement("article");
  card.className = "conteudo-card";

  const titulo = document.createElement("h3");
  titulo.textContent = dados.titulo || "Sem título";

  const descricao = document.createElement("p");
  descricao.textContent = dados.descricao || "";

  const data = document.createElement("small");
  data.textContent = dados.data || "";

  card.append(titulo, descricao, data);

  return card;
}

// Carregamento de conteúdos públicos e administrativos
async function carregarConteudos() {
  try {
    const resultado = await getDocs(conteudosRef);
    const itens = [];

    resultado.forEach(item => {
      itens.push({
        id: item.id,
        ...item.data()
      });
    });

    itens.sort((a, b) =>
      String(b.criadoEm || "").localeCompare(
        String(a.criadoEm || "")
      )
    );

    // Conteúdos visíveis para todos os visitantes
    const publico = document.getElementById("conteudos-publicos");

    if (publico) {
      publico.replaceChildren();

      if (itens.length === 0) {
        publico.textContent =
          "Ainda não há conteúdos publicados.";
      }

      const categoriasPresentes = [
        ...new Set(itens.map(item => item.categoria || "outros"))
      ];

      categoriasPresentes.forEach(categoria => {
        const grupo = document.createElement("div");
        grupo.className = "grupo-categoria";

        const tituloGrupo = document.createElement("h3");
        tituloGrupo.textContent =
          categorias[categoria] || categoria;

        const grade = document.createElement("div");
        grade.className = "conteudos";

        itens
          .filter(item => item.categoria === categoria)
          .forEach(item => {
            grade.appendChild(criarCartao(item));
          });

        grupo.append(tituloGrupo, grade);
        publico.appendChild(grupo);
      });
    }

    // Galeria pública de fotografias
    if (galeria) {
      galeria.replaceChildren();

      const fotografias = itens.filter(item => item.imagemUrl);

      if (fotografias.length === 0) {
        galeria.textContent =
          "As fotografias adicionadas aos conteúdos aparecerão aqui.";
      }

      fotografias.forEach(item => {
        const card = document.createElement("article");
        card.className = "conteudo-card";

        const imagem = document.createElement("img");

        imagem.src = item.imagemUrl;
        imagem.alt = item.titulo || "Fotografia do Portitech Sapiens";
        imagem.loading = "lazy";
        imagem.style.width = "100%";
        imagem.style.borderRadius = "8px";

        imagem.onerror = () => {
          imagem.alt = "Não foi possível carregar esta fotografia.";
          imagem.removeAttribute("src");
        };

        const titulo = document.createElement("h3");
        titulo.textContent = item.titulo || "Registro";

        card.append(imagem, titulo);
        galeria.appendChild(card);
      });
    }

    // Lista administrativa: somente administrador
    if (lista && ehAdministrador(auth.currentUser)) {
      lista.replaceChildren();

      itens.forEach(item => {
        const card = criarCartao(item);

        const botaoExcluir = document.createElement("button");

        botaoExcluir.type = "button";
        botaoExcluir.textContent = "Excluir";
        botaoExcluir.className = "botao-excluir";

        botaoExcluir.addEventListener("click", async () => {
          if (!ehAdministrador(auth.currentUser)) {
            alert("Acesso não autorizado.");
            return;
          }

          if (!confirm("Deseja realmente excluir este conteúdo?")) {
            return;
          }

          try {
            await deleteDoc(doc(db, "conteudos", item.id));

            await carregarConteudos();

            alert("Conteúdo excluído.");

          } catch (erro) {
            console.error(erro);
            alert("Erro ao excluir: " + erro.message);
          }
        });

        card.appendChild(botaoExcluir);
        lista.appendChild(card);
      });
    }

  } catch (erro) {
    console.error("Erro ao carregar conteúdos:", erro);

    const publico = document.getElementById("conteudos-publicos");

    if (publico) {
      publico.textContent =
        "Não foi possível carregar os conteúdos. Verifique a conexão.";
    }
  }
}

// Sair do painel administrativo
window.sairAdmin = async () => {
  await signOut(auth);
};
