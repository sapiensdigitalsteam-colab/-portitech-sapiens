import { auth, db } from "./firebase-config.js";

import {
  collection,
  addDoc,
  getDocs,
  doc,
  deleteDoc,
  updateDoc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// =====================================
// CONFIGURAÇÕES GERAIS
// =====================================

const ADMIN_EMAIL = "sapiens.digital.steam@gmail.com";

const conteudosRef = collection(db, "conteudos");
const configRef = doc(db, "configuracoes", "site");

const $ = id => document.getElementById(id);

const formulario = $("form-conteudo");
const lista = $("lista-conteudos");
const loginForm = $("login-form");
const painel = $("painel-admin");
const areaLogin = $("area-login");
const secaoAdmin = $("administracao");
const secaoGaleria = $("galeria");
const publico = $("conteudos-publicos");

const ADMIN_MODE =
  new URLSearchParams(window.location.search).get("admin") === "1";

let campoFoto = $("imagemArquivo");
let editandoId = null;
let itensAtuais = [];

const categorias = [
  { valor: "apresentacoes", nome: "Apresentações" },
  { valor: "premiacoes", nome: "Premiações" },
  { valor: "oficinas", nome: "Oficinas" },
  { valor: "projetos-resumos", nome: "Projetos e resumos" }
];

const categoriasAntigas = {
  projetos: "Projetos",
  eventos: "Eventos",
  participacoes: "Participações",
  viagens: "Viagens"
};

const coresPadrao = {
  principal: "#315C45",
  botoes: "#315C45",
  menu: "#DCE7D9",
  fundo: "#EAF0E6",
  texto: "#294536",
  secoes: "#FFFFFF",
  destaque: "#66866A"
};

// =====================================
// AUTORIZAÇÃO
// =====================================

function ehAdministrador(user) {
  return Boolean(
    user &&
    user.email?.trim().toLowerCase() === ADMIN_EMAIL &&
    user.emailVerified === true
  );
}

function verificarAdministrador() {
  if (!ehAdministrador(auth.currentUser)) {
    alert("Você não tem autorização para realizar esta ação.");
    return false;
  }

  return true;
}

// =====================================
// CATEGORIAS
// =====================================

function nomeCategoria(valor) {
  const nova = categorias.find(c => c.valor === valor);

  if (nova) return nova.nome;

  return categoriasAntigas[valor] || valor || "Outros";
}

function preencherCategorias(select, valorAtual = "") {
  if (!select) return;

  select.replaceChildren();

  categorias.forEach(categoria => {
    const opcao = document.createElement("option");
    opcao.value = categoria.valor;
    opcao.textContent = categoria.nome;
    select.appendChild(opcao);
  });

  // Mantém compatibilidade com publicações antigas.
  if (
    valorAtual &&
    !categorias.some(c => c.valor === valorAtual)
  ) {
    const opcao = document.createElement("option");
    opcao.value = valorAtual;
    opcao.textContent = nomeCategoria(valorAtual);
    select.appendChild(opcao);
  }

  if (valorAtual) select.value = valorAtual;
}

preencherCategorias($("categoria"));

// =====================================
// FOTOGRAFIAS
// =====================================

if (formulario && !campoFoto) {
  const rotulo = document.createElement("label");
  rotulo.textContent = "Fotografia do celular";

  campoFoto = document.createElement("input");
  campoFoto.type = "file";
  campoFoto.id = "imagemArquivo";
  campoFoto.accept = "image/*";

  formulario.insertBefore(
    rotulo,
    formulario.querySelector('button[type="submit"]')
  );

  formulario.insertBefore(
    campoFoto,
    formulario.querySelector('button[type="submit"]')
  );
}

if (formulario && !$("imagemUrl")) {
  const campo = document.createElement("input");

  campo.id = "imagemUrl";
  campo.type = "url";
  campo.placeholder = "Ou cole o link da fotografia";

  formulario.insertBefore(
    campo,
    formulario.querySelector('button[type="submit"]')
  );
}

async function comprimirImagem(arquivo) {
  if (!arquivo || !arquivo.type.startsWith("image/")) {
    throw new Error("Selecione uma imagem válida.");
  }

  if (arquivo.size > 12 * 1024 * 1024) {
    throw new Error("A imagem original deve ter até 12 MB.");
  }

  const imagem = new Image();
  const url = URL.createObjectURL(arquivo);

  try {
    await new Promise((resolve, reject) => {
      imagem.onload = resolve;
      imagem.onerror = reject;
      imagem.src = url;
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

    contexto.drawImage(
      imagem,
      0,
      0,
      canvas.width,
      canvas.height
    );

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
        "A imagem ficou muito grande. Escolha outra fotografia."
      );
    }

    return await new Promise((resolve, reject) => {
      const leitor = new FileReader();

      leitor.onload = () => resolve(leitor.result);
      leitor.onerror = reject;

      leitor.readAsDataURL(blob);
    });

  } finally {
    URL.revokeObjectURL(url);
  }
}

// =====================================
// PERSONALIZAÇÃO DOS TEXTOS
// =====================================

function obterTextosAtuais() {
  const textos = {};

  document.querySelectorAll("[data-edit-key]").forEach(elemento => {
    const chave = elemento.dataset.editKey;

    if (chave && textos[chave] === undefined) {
      textos[chave] = elemento.textContent.trim();
    }
  });

  return textos;
}

function aplicarTextos(textos = {}) {
  document.querySelectorAll("[data-edit-key]").forEach(elemento => {
    const chave = elemento.dataset.editKey;

    if (textos[chave] !== undefined) {
      elemento.textContent = textos[chave];
    }
  });
}

function aplicarCores(cores = {}) {
  const mapa = {
    principal: "--verde-principal",
    botoes: "--verde-botoes",
    menu: "--verde-menu",
    fundo: "--fundo-pagina",
    texto: "--cor-texto",
    secoes: "--cor-secoes",
    destaque: "--cor-destaque"
  };

  Object.entries(mapa).forEach(([chave, variavel]) => {
    if (cores[chave]) {
      document.documentElement.style.setProperty(
        variavel,
        cores[chave]
      );
    }
  });
}

function aplicarImagensERedes(config = {}) {
  const logo = $("logo-site");

  if (logo && config.logoUrl) {
    logo.src = config.logoUrl;
  }

  const instagram = config.instagramUrl;

  if (instagram) {
    ["link-instagram", "instagram-rodape"].forEach(id => {
      const elemento = $(id);

      if (elemento) {
        elemento.href = instagram;
      }
    });
  }
}

async function carregarPersonalizacao() {
  try {
    const resultado = await getDoc(configRef);

    if (!resultado.exists()) return;

    const config = resultado.data();

    aplicarTextos(config.textosPadrao || config.textos || {});
    aplicarCores(config.cores || {});
    aplicarImagensERedes(config);

    if ($("editor-logo")) {
      $("editor-logo").value = config.logoUrl || "";
    }

    if ($("editor-instagram")) {
      $("editor-instagram").value = config.instagramUrl || "";
    }

    const mapa = {
      principal: "cor-principal",
      botoes: "cor-botoes",
      menu: "cor-menu",
      fundo: "cor-fundo",
      texto: "cor-texto",
      secoes: "cor-secoes",
      destaque: "cor-destaque"
    };

    Object.entries(mapa).forEach(([chave, id]) => {
      if ($(id) && config.cores?.[chave]) {
        $(id).value = config.cores[chave];
      }
    });

  } catch (erro) {
    console.error("Erro ao carregar personalização:", erro);
  }
}

// =====================================
// EDITOR DE TEXTOS
// =====================================

function montarEditorTextos() {
  const editor = $("editor-textos");

  if (!editor) return;

  editor.replaceChildren();

  const textos = obterTextosAtuais();

  Object.entries(textos).forEach(([chave, valor]) => {
    const grupo = document.createElement("div");
    grupo.className = "editor-campo";

    const rotulo = document.createElement("label");
    rotulo.textContent = chave;

    const campo = document.createElement("textarea");
    campo.dataset.textoEditor = chave;
    campo.value = valor;
    campo.rows = 2;

    grupo.append(rotulo, campo);
    editor.appendChild(grupo);
  });
}

function lerEditorTextos() {
  const textos = {};

  document.querySelectorAll("[data-texto-editor]").forEach(campo => {
    textos[campo.dataset.textoEditor] = campo.value;
  });

  return textos;
}

// =====================================
// SALVAR PERSONALIZAÇÃO
// =====================================

const botaoPersonalizacao = $("salvar-personalizacao");

if (botaoPersonalizacao) {
  botaoPersonalizacao.addEventListener("click", async () => {
    if (!verificarAdministrador()) return;

    try {
      const cores = {
        principal: $("cor-principal")?.value || coresPadrao.principal,
        botoes: $("cor-botoes")?.value || coresPadrao.botoes,
        menu: $("cor-menu")?.value || coresPadrao.menu,
        fundo: $("cor-fundo")?.value || coresPadrao.fundo,
        texto: $("cor-texto")?.value || coresPadrao.texto,
        secoes: $("cor-secoes")?.value || coresPadrao.secoes,
        destaque: $("cor-destaque")?.value || coresPadrao.destaque
      };

      const textos = lerEditorTextos();

      const logoUrl = $("editor-logo")?.value.trim() || "";
      const instagramUrl =
        $("editor-instagram")?.value.trim() || "";

      await setDoc(configRef, {
        textosPadrao: textos,
        textos,
        cores,
        logoUrl,
        instagramUrl,
        atualizadoEm: new Date().toISOString()
      }, { merge: true });

      aplicarTextos(textos);
      aplicarCores(cores);
      aplicarImagensERedes({ logoUrl, instagramUrl });

      alert("Personalização salva com sucesso!");

    } catch (erro) {
      console.error(erro);
      alert("Erro ao salvar personalização: " + erro.message);
    }
  });
}

// =====================================
// CARTÕES PÚBLICOS
// =====================================

function criarCartao(dados) {
  const card = document.createElement("article");
  card.className = "conteudo-card";

  const imagemFonte = dados.imagemBase64 || dados.imagemUrl;

  if (imagemFonte) {
    const imagem = document.createElement("img");

    imagem.src = imagemFonte;
    imagem.alt = dados.titulo || "Fotografia do Portitech Sapiens";
    imagem.loading = "lazy";

    card.appendChild(imagem);
  }

  const categoria = document.createElement("small");
  categoria.textContent = nomeCategoria(dados.categoria);

  const titulo = document.createElement("h3");
  titulo.textContent = dados.titulo || "Sem título";

  const descricao = document.createElement("p");
  descricao.textContent = dados.descricao || "";

  const data = document.createElement("small");
  data.textContent = dados.data || "";

  card.append(categoria, titulo, descricao, data);

  return card;
}

// =====================================
// PUBLICAR NOVO CONTEÚDO
// =====================================

if (formulario) {
  formulario.addEventListener("submit", async event => {
    event.preventDefault();

    if (!verificarAdministrador()) return;

    const botao = formulario.querySelector('button[type="submit"]');

    const categoria = $("categoria").value;
    const titulo = $("titulo").value.trim();
    const descricao = $("descricao").value.trim();
    const data = $("data").value.trim();

    const arquivo = campoFoto?.files?.[0] || null;
    const imagemUrl = $("imagemUrl")?.value.trim() || "";

    if (!titulo || !descricao) {
      alert("Preencha o título e a descrição.");
      return;
    }

    try {
      botao.disabled = true;
      botao.textContent = "Preparando publicação...";

      let imagemBase64 = "";

      if (arquivo) {
        imagemBase64 = await comprimirImagem(arquivo);
      }

      botao.textContent = "Salvando...";

      await addDoc(conteudosRef, {
        categoria,
        titulo,
        descricao,
        data,
        imagemUrl,
        imagemBase64,
        ordem: Date.now(),
        criadoEm: new Date().toISOString()
      });

      formulario.reset();

      await carregarConteudos();

      alert("Publicação realizada com sucesso!");

    } catch (erro) {
      console.error(erro);
      alert("Erro ao publicar: " + erro.message);

    } finally {
      botao.disabled = false;
      botao.textContent = "Publicar conteúdo";
    }
  });
}

// =====================================
// EDIÇÃO DE PUBLICAÇÕES
// =====================================

function criarEditorPublicacao(item) {
  const editor = document.createElement("div");
  editor.className = "editor-campo";

  const titulo = document.createElement("h3");
  titulo.textContent = "Editar publicação";

  const campoCategoria = document.createElement("select");
  preencherCategorias(campoCategoria, item.categoria);

  const campoTitulo = document.createElement("input");
  campoTitulo.value = item.titulo || "";
  campoTitulo.placeholder = "Título";

  const campoDescricao = document.createElement("textarea");
  campoDescricao.value = item.descricao || "";
  campoDescricao.rows = 4;
  campoDescricao.placeholder = "Descrição";

  const campoData = document.createElement("input");
  campoData.value = item.data || "";
  campoData.placeholder = "Data ou ano";

  const campoImagem = document.createElement("input");
  campoImagem.type = "file";
  campoImagem.accept = "image/*";

  const aviso = document.createElement("small");
  aviso.textContent =
    "Selecione uma nova fotografia somente se desejar substituir a atual.";

  const salvar = document.createElement("button");
  salvar.type = "button";
  salvar.textContent = "Salvar alterações";

  const cancelar = document.createElement("button");
  cancelar.type = "button";
  cancelar.textContent = "Cancelar";
  cancelar.style.marginLeft = "8px";

  cancelar.addEventListener("click", () => {
    editor.remove();
  });

  salvar.addEventListener("click", async () => {
    if (!verificarAdministrador()) return;

    try {
      salvar.disabled = true;
      salvar.textContent = "Salvando...";

      const atualizacao = {
        categoria: campoCategoria.value,
        titulo: campoTitulo.value.trim(),
        descricao: campoDescricao.value.trim(),
        data: campoData.value.trim(),
        atualizadoEm: new Date().toISOString()
      };

      if (!atualizacao.titulo || !atualizacao.descricao) {
        throw new Error("Preencha o título e a descrição.");
      }

      const novaFoto = campoImagem.files[0];

      if (novaFoto) {
        atualizacao.imagemBase64 = await comprimirImagem(novaFoto);
        atualizacao.imagemUrl = "";
      }

      await updateDoc(
        doc(db, "conteudos", item.id),
        atualizacao
      );

      alert("Publicação atualizada!");

      await carregarConteudos();

    } catch (erro) {
      console.error(erro);
      alert("Erro ao editar: " + erro.message);

    } finally {
      salvar.disabled = false;
      salvar.textContent = "Salvar alterações";
    }
  });

  editor.append(
    titulo,
    campoCategoria,
    campoTitulo,
    campoDescricao,
    campoData,
    aviso,
    campoImagem,
    salvar,
    cancelar
  );

  return editor;
}

// =====================================
// GERENCIADOR DA GALERIA
// =====================================

async function excluirPublicacao(item) {
  if (!verificarAdministrador()) return;

  if (!confirm("Deseja realmente excluir esta publicação?")) {
    return;
  }

  try {
    await deleteDoc(doc(db, "conteudos", item.id));

    alert("Publicação excluída.");

    await carregarConteudos();

  } catch (erro) {
    console.error(erro);
    alert("Erro ao excluir: " + erro.message);
  }
}

async function alterarOrdem(indice, direcao) {
  if (!verificarAdministrador()) return;

  const novoIndice = indice + direcao;

  if (novoIndice < 0 || novoIndice >= itensAtuais.length) {
    return;
  }

  const copia = [...itensAtuais];

  const temporario = copia[indice];

  copia[indice] = copia[novoIndice];
  copia[novoIndice] = temporario;

  try {
    for (let i = 0; i < copia.length; i++) {
      await updateDoc(
        doc(db, "conteudos", copia[i].id),
        { ordem: i + 1 }
      );
    }

    await carregarConteudos();

  } catch (erro) {
    console.error(erro);
    alert("Não foi possível reorganizar as publicações.");
  }
}

function montarListaAdministrativa(itens) {
  if (!lista || !ehAdministrador(auth.currentUser)) return;

  lista.replaceChildren();

  itens.forEach((item, indice) => {
    const card = criarCartao(item);

    const editar = document.createElement("button");
    editar.type = "button";
    editar.textContent = "Editar";

    editar.addEventListener("click", () => {
      const editorExistente = card.querySelector(".editor-campo");

      if (editorExistente) {
        editorExistente.remove();
        return;
      }

      card.appendChild(criarEditorPublicacao(item));
    });

    const excluir = document.createElement("button");
    excluir.type = "button";
    excluir.textContent = "Excluir";
    excluir.className = "botao-excluir";

    excluir.addEventListener("click", () => {
      excluirPublicacao(item);
    });

    const subir = document.createElement("button");
    subir.type = "button";
    subir.textContent = "↑ Subir";

    subir.disabled = indice === 0;
    subir.addEventListener("click", () => {
      alterarOrdem(indice, -1);
    });

    const descer = document.createElement("button");
    descer.type = "button";
    descer.textContent = "↓ Descer";

    descer.disabled = indice === itens.length - 1;
    descer.addEventListener("click", () => {
      alterarOrdem(indice, 1);
    });

    card.append(
      editar,
      excluir,
      subir,
      descer
    );

    lista.appendChild(card);
  });
}

// =====================================
// CARREGAR CONTEÚDOS
// =====================================

async function carregarConteudos() {
  try {
    const resultado = await getDocs(conteudosRef);

    const itens = [];

    resultado.forEach(documento => {
      itens.push({
        id: documento.id,
        ...documento.data()
      });
    });

    itens.sort((a, b) => {
      const ordemA = Number(a.ordem);
      const ordemB = Number(b.ordem);

      if (
        Number.isFinite(ordemA) &&
        Number.isFinite(ordemB) &&
        ordemA !== ordemB
      ) {
        return ordemA - ordemB;
      }

      return String(b.criadoEm || "").localeCompare(
        String(a.criadoEm || "")
      );
    });

    itensAtuais = itens;

    // Conteúdos públicos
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

        const titulo = document.createElement("h3");
        titulo.textContent = nomeCategoria(categoria);

        const grade = document.createElement("div");
        grade.className = "conteudos";

        itens
          .filter(item => item.categoria === categoria)
          .forEach(item => {
            grade.appendChild(criarCartao(item));
          });

        grupo.append(titulo, grade);
        publico.appendChild(grupo)
