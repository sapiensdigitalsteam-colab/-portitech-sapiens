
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
const secaoGaleria = document.getElementById("galeria");

let galeria = document.getElementById("galeria-conteudos");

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

// Cria o campo para selecionar fotografias do celular
let campoFoto = document.getElementById("imagemArquivo");

if (formulario && !campoFoto) {
  const rotulo = document.createElement("label");
  rotulo.textContent = "Adicionar fotografia do celular";

  campoFoto = document.createElement("input");
  campoFoto.id = "imagemArquivo";
  campoFoto.type = "file";
  campoFoto.accept = "image/*";
  campoFoto.setAttribute("aria-label", "Selecionar fotografia");

  const botao = formulario.querySelector('button[type="submit"]');

  formulario.insertBefore(rotulo, botao);
  formulario.insertBefore(campoFoto, botao);
}

// Campo de link continua disponível para conteúdos antigos
if (formulario && !document.getElementById("imagemUrl")) {
  const campoImagem = document.createElement("input");
  campoImagem.id = "imagemUrl";
  campoImagem.type = "url";
  campoImagem.placeholder = "Ou cole um link de imagem (opcional)";
  campoImagem.setAttribute("aria-label", "Link da fotografia");

  formulario.insertBefore(
    campoImagem,
    formulario.querySelector('button[type="submit"]')
  );
}

// Cria a área da galeria
if (secaoGaleria && !galeria) {
  galeria = document.createElement("div");
  galeria.id = "galeria-conteudos";
  galeria.className = "conteudos";
  secaoGaleria.appendChild(galeria);
}

// Reduz a fotografia para economizar espaço no Firestore
async function comprimirImagem(arquivo) {
  if (!arquivo || !arquivo.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido.");
  }

  if (arquivo.size > 12 * 1024 * 1024) {
    throw new Error("A imagem original deve ter no máximo 12 MB.");
  }

  const imagem = new Image();
  const urlTemporaria = URL.createObjectURL(arquivo);

  try {
    await new Promise((resolve, reject) => {
      imagem.onload = resolve;
      imagem.onerror = () => reject(
        new Error("Não foi possível abrir essa imagem.")
      );
      imagem.src = urlTemporaria;
    });

    const limite = 1200;
    const proporcao = Math.min(
      1,
      limite / Math.max(imagem.width, imagem.height)
    );

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(imagem.width * proporcao);
    canvas.height = Math.round(imagem.height * proporcao);

    const contexto = canvas.getContext("2d");
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);

    let qualidade = 0.78;
    let blob = await new Promise(resolve =>
      canvas.toBlob(resolve, "image/jpeg", qualidade)
    );

    while (blob && blob.size > 430 * 1024 && qualidade > 0.35) {
      qualidade -= 0.08;
      blob = await new Promise(resolve =>
        canvas.toBlob(resolve, "image/jpeg", qualidade)
      );
    }

    if (!blob || blob.size > 430 * 1024) {
      throw new Error(
        "Não foi possível reduzir a imagem o suficiente. Escolha outra fotografia."
      );
    }

    return await new Promise((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onload = () => resolve(leitor.result);
      leitor.onerror = () => reject(
        new Error("Não foi possível processar a fotografia.")
      );
      leitor.readAsDataURL(blob);
    });

  } finally {
    URL.revokeObjectURL(urlTemporaria);
  }
}

// Acesso e carregamento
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
        alert("Acesso não autorizado. Confira o e-mail e a confirmação da conta.");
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

// Publicação de conteúdo com fotografia
if (formulario) {
  formulario.addEventListener("submit", async event => {
    event.preventDefault();

    if (!ehAdministrador(auth.currentUser)) {
      alert("Acesso não autorizado.");
      return;
    }

    const botao = formulario.querySelector('button[type="submit"]');

    const categoria = document.getElementById("categoria").value;
    const titulo = document.getElementById("titulo").value.trim();
    const descricao = document.getElementById("descricao").value.trim();
    const data = document.getElementById("data").value.trim();

    const arquivo = campoFoto?.files?.[0] || null;
    const imagemUrl =
      document.getElementById("imagemUrl")?.value.trim() || "";

    if (!titulo || !descricao) {
      alert("Preencha o título e a descrição.");
      return;
    }

    try {
      if (botao) {
        botao.disabled = true;
        botao.textContent = "Preparando publicação...";
      }

      let imagemBase64 = "";

      if (arquivo) {
        imagemBase64 = await comprimirImagem(arquivo);
      }

      if (botao) botao.textContent = "Salvando conteúdo...";

      await addDoc(conteudosRef, {
        categoria,
        titulo,
        descricao,
        data,
        imagemUrl,
        imagemBase64,
        criadoEm: new Date().toISOString()
      });

      formulario.reset();
      await carregarConteudos();

      alert("Conteúdo e fotografia publicados com sucesso!");

    } catch (erro) {
      console.error(erro);
      alert("Erro ao publicar: " + erro.message);

    } finally {
      if (botao) {
        botao.disabled = false;
        botao.textContent = "Publicar conteúdo";
      }
    }
  });
}

// Cria cartão de conteúdo
function criarCartao(dados) {
  const card = document.createElement("article");
  card.className = "conteudo-card";

  const imagemFonte = dados.imagemBase64 || dados.imagemUrl;

  if (imagemFonte) {
    const imagem = document.createElement("img");
    imagem.src = imagemFonte;
    imagem.alt = dados.titulo || "Fotografia do Portitech Sapiens";
    imagem.loading = "lazy";
    imagem.style.width = "100%";
    imagem.style.maxHeight = "260px";
    imagem.style.objectFit = "cover";
    imagem.style.borderRadius = "8px";
    imagem.style.marginBottom = "12px";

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

// Carrega conteúdos públicos e administrativos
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

    const publico = document.getElementById("conteudos-publicos");

    if (publico) {
      publico.replaceChildren();

      if (itens.length === 0) {
        publico.textContent = "Ainda não há conteúdos publicados.";
      }

      const categoriasPresentes = [
        ...new Set(itens.map(item => item.categoria || "outros"))
      ];

      categoriasPresentes.forEach(categoria => {
        const grupo = document.createElement("div");
        grupo.className = "grupo-categoria";

        const tituloGrupo = document.createElement("h3");
        tituloGrupo.textContent = categorias[categoria] || categoria;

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

    // Galeria pública
    if (galeria) {
      galeria.replaceChildren();

      const fotografias = itens.filter(
        item => item.imagemBase64 || item.imagemUrl
      );

      if (fotografias.length === 0) {
        galeria.textContent =
          "As fotografias adicionadas aos conteúdos aparecerão aqui.";
      }

      fotografias.forEach(item => {
        const card = document.createElement("article");
        card.className = "conteudo-card";

        const imagem = document.createElement("img");
        imagem.src = item.imagemBase64 || item.imagemUrl;
        imagem.alt = item.titulo || "Fotografia do Portitech Sapiens";
        imagem.loading = "lazy";
        imagem.style.width = "100%";
        imagem.style.borderRadius = "8px";

        const titulo = document.createElement("h3");
        titulo.textContent = item.titulo || "Registro";

        card.append(imagem, titulo);
        galeria.appendChild(card);
      });
    }

    // Lista administrativa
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
  window.location.href = window.location.pathname;
};
  
