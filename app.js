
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

// CONFIGURAÇÕES
const ADMIN_EMAIL = "sapiens.digital.steam@gmail.com";
const ADMIN_MODE =
  new URLSearchParams(window.location.search).get("admin") === "1";

const conteudosRef = collection(db, "conteudos");

const secaoAdmin = document.getElementById("administracao");
const linkAdmin = document.getElementById("link-admin");
const formularioLogin = document.getElementById("login-form");
const formularioConteudo = document.getElementById("form-conteudo");
const areaLogin = document.getElementById("area-login");
const painel = document.getElementById("painel-admin");
const lista = document.getElementById("lista-conteudos");
const publico = document.getElementById("conteudos-publicos");

const galeria = document.getElementById("galeria");

const categorias = {
  projetos: "Projetos",
  eventos: "Eventos",
  premiacoes: "Premiações",
  participacoes: "Participações",
  viagens: "Viagens"
};

// MOSTRAR ADMINISTRAÇÃO SOMENTE NO ENDEREÇO ADMINISTRATIVO
if (secaoAdmin) {
  secaoAdmin.hidden = !ADMIN_MODE;
}

if (linkAdmin) {
  linkAdmin.hidden = !ADMIN_MODE;
}

// VERIFICAÇÃO DO ADMINISTRADOR
function ehAdministrador(user) {
  return Boolean(
    user &&
    user.email?.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    user.emailVerified === true
  );
}

// CRIAR CARTÃO DE CONTEÚDO
function criarCartao(dados) {
  const card = document.createElement("article");
  card.className = "conteudo-card";

  if (dados.imagemUrl) {
    const imagem = document.createElement("img");
    imagem.src = dados.imagemUrl;
    imagem.alt = dados.titulo || "Fotografia do projeto";
    imagem.loading = "lazy";
    card.appendChild(imagem);
  }

  const titulo = document.createElement("h3");
  titulo.textContent = dados.titulo || "Sem título";

  const descricao = document.createElement("p");
  descricao.textContent = dados.descricao || "";

  const data = document.createElement("small");
  data.textContent = dados.data || "";

  card.append(titulo, descricao, data);

  return card;
}

// CARREGAR CONTEÚDOS PARA TODOS OS VISITANTES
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

    // CONTEÚDOS PÚBLICOS
    if (publico) {
      publico.replaceChildren();

      if (itens.length === 0) {
        publico.textContent =
          "Ainda não há conteúdos publicados.";
      } else {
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
    }

    // GALERIA PÚBLICA
    if (galeria) {
      let areaGaleria =
        document.getElementById("galeria-conteudos");

      if (!areaGaleria) {
        areaGaleria = document.createElement("div");
        areaGaleria.id = "galeria-conteudos";
        areaGaleria.className = "conteudos";
        galeria.appendChild(areaGaleria);
      }

      areaGaleria.replaceChildren();

      const fotografias = itens.filter(item => item.imagemUrl);

      if (fotografias.length === 0) {
        areaGaleria.textContent =
          "As fotografias adicionadas aos conteúdos aparecerão aqui.";
      }

      fotografias.forEach(item => {
        const card = document.createElement("article");
        card.className = "conteudo-card";

        const imagem = document.createElement("img");
        imagem.src = item.imagemUrl;
        imagem.alt = item.titulo || "Fotografia do Portitech Sapiens";
        imagem.loading = "lazy";

        const titulo = document.createElement("h3");
        titulo.textContent = item.titulo || "Registro";

        card.append(imagem, titulo);
        areaGaleria.appendChild(card);
      });
    }

    // LISTA ADMINISTRATIVA
    if (lista) {
      lista.replaceChildren();

      if (ADMIN_MODE && ehAdministrador(auth.currentUser)) {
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
    }

  } catch (erro) {
    console.error("Erro ao carregar conteúdos:", erro);

    if (publico) {
      publico.textContent =
        "Não foi possível carregar os conteúdos. Verifique a conexão.";
    }
  }
}

// ACOMPANHAR LOGIN
onAuthStateChanged(auth, async user => {
  const autorizado = ehAdministrador(user);

  if (secaoAdmin) {
    secaoAdmin.hidden = !ADMIN_MODE;
  }

  if (linkAdmin) {
    linkAdmin.hidden = !ADMIN_MODE;
  }

  if (areaLogin) {
    areaLogin.hidden = !ADMIN_MODE || autorizado;
  }

  if (painel) {
    painel.hidden = !ADMIN_MODE || !autorizado;
  }

  // Visitantes também carregam os conteúdos públicos.
  await carregarConteudos();
});

// LOGIN ADMINISTRATIVO
if (formularioLogin) {
  formularioLogin.addEventListener("submit", async event => {
    event.preventDefault();

    if (!ADMIN_MODE) {
      alert("Acesso administrativo indisponível nesta página.");
      return;
    }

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

// PUBLICAR CONTEÚDO
if (formularioConteudo) {
  formularioConteudo.addEventListener("submit", async event => {
    event.preventDefault();

    if (!ADMIN_MODE || !ehAdministrador(auth.currentUser)) {
      alert("Acesso não autorizado.");
      return;
    }

    const categoria = document.getElementById("categoria").value;
    const titulo = document.getElementById("titulo").value.trim();
    const descricao = document.getElementById("descricao").value.trim();
    const data = document.getElementById("data").value.trim();
    const imagemUrl = document.getElementById("imagemUrl").value.trim();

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

      formularioConteudo.reset();
      await carregarConteudos();

      alert("Conteúdo publicado com sucesso!");

    } catch (erro) {
      console.error(erro);
      alert("Erro ao publicar: " + erro.message);
    }
  });
}

// SAIR DO PAINEL
window.sairAdmin = async () => {
  await signOut(auth);
  window.location.href =
    window.location.pathname;
};
