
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

// ==========================================
// CONFIGURAÇÕES
// ==========================================

const ADMIN_EMAIL = "sapiens.digital.steam@gmail.com";

const conteudosRef = collection(db, "conteudos");
const configRef = doc(db, "configuracoes", "site");

const $ = id => document.getElementById(id);

const ADMIN_MODE =
  new URLSearchParams(window.location.search).get("admin") === "1";

const formulario = $("form-conteudo");
const loginForm = $("login-form");
const painel = $("painel-admin");
const areaLogin = $("area-login");
const secaoAdmin = $("administracao");
const publico = $("conteudos-publicos");
const galeria = $("galeria-conteudos");
const lista = $("lista-conteudos");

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

const mapaCores = {
  principal: "--verde-principal",
  botoes: "--verde-botoes",
  menu: "--verde-menu",
  fundo: "--fundo-pagina",
  texto: "--cor-texto",
  secoes: "--cor-secoes",
  destaque: "--cor-destaque"
};

const idsCores = {
  principal: "cor-principal",
  botoes: "cor-botoes",
  menu: "cor-menu",
  fundo: "cor-fundo",
  texto: "cor-texto",
  secoes: "cor-secoes",
  destaque: "cor-destaque"
};

// ==========================================
// AUTENTICAÇÃO E ACESSO ADMINISTRATIVO
// ==========================================

function ehAdministrador(user = auth.currentUser) {
  return Boolean(
    user &&
    user.email &&
    user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    user.emailVerified === true
  );
}

function exigirAdmin() {
  if (!ADMIN_MODE || !ehAdministrador()) {
    alert("Entre na área administrativa com a conta autorizada.");
    return false;
  }

  return true;
}

function atualizarPainel(autorizado) {
  if (areaLogin) {
    areaLogin.hidden = autorizado;
  }

  if (painel) {
    painel.hidden = !autorizado;
  }

  if (autorizado) {
    montarEditorTextos();
    carregarPersonalizacao();
    carregarConteudos();
  }
}

// A área administrativa só aparece quando o endereço contém ?admin=1.
if (secaoAdmin) {
  secaoAdmin.hidden = !ADMIN_MODE;
}

if ($("link-admin")) {
  $("link-admin").hidden = !ADMIN_MODE;
}

// Acompanha a sessão do Firebase.
onAuthStateChanged(auth, async user => {
  if (!ADMIN_MODE) {
    if (secaoAdmin) secaoAdmin.hidden = true;
    return;
  }

  if (!user) {
    atualizarPainel(false);
    return;
  }

  try {
    await reload(user);

    if (!ehAdministrador(user)) {
      await signOut(auth);
      atualizarPainel(false);
      alert("Esta conta não possui autorização administrativa.");
      return;
    }

    atualizarPainel(true);

  } catch (erro) {
    console.error("Erro na autenticação:", erro);
    atualizarPainel(false);
  }
});

// Login
loginForm?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!ADMIN_MODE) {
    alert("Acesse primeiro o endereço administrativo.");
    return;
  }

  const email = $("email").value.trim();
  const senha = $("senha").value;
  const botao = loginForm.querySelector('button[type="submit"]');

  try {
    botao.disabled = true;
    botao.textContent = "Verificando acesso...";

    const resultado = await signInWithEmailAndPassword(
      auth,
      email,
      senha
    );

    await reload(resultado.user);

    if (!ehAdministrador(resultado.user)) {
      await signOut(auth);
      throw new Error(
        "Use o e-mail administrativo verificado para entrar."
      );
    }

    atualizarPainel(true);
    loginForm.reset();

    alert("Acesso administrativo autorizado!");

  } catch (erro) {
    console.error(erro);
    alert("Não foi possível entrar: " + erro.message);

  } finally {
    botao.disabled = false;
    botao.textContent = "Entrar";
  }
});

// Sair
$("botao-sair")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    atualizarPainel(false);
    alert("Você saiu da administração.");
  } catch (erro) {
    alert("Erro ao sair: " + erro.message);
  }
});

// ==========================================
// CATEGORIAS
// ==========================================

function nomeCategoria(valor) {
  const nova = categorias.find(c => c.valor === valor);

  if (nova) return nova.nome;

  return categoriasAntigas[valor] || valor || "Outros";
}

function preencherCategorias(select, atual = "") {
  if (!select) return;

  select.replaceChildren();

  categorias.forEach(categoria => {
    const opcao = document.createElement("option");
    opcao.value = categoria.valor;
    opcao.textContent = categoria.nome;
    select.appendChild(opcao);
  });

  if (
    atual &&
    !categorias.some(c => c.valor === atual)
  ) {
    const opcao = document.createElement("option");
    opcao.value = atual;
    opcao.textContent = nomeCategoria(atual);
    select.appendChild(opcao);
  }

  if (atual) select.value = atual;
}

preencherCategorias($("categoria"));

// ==========================================
// FOTOGRAFIAS
// ==========================================

async function comprimirImagem(arquivo) {
  if (!arquivo || !arquivo.type.startsWith("image/")) {
    throw new Error("Selecione uma fotografia válida.");
  }

  if (arquivo.size > 12 * 1024 * 1024) {
    throw new Error("A imagem original deve ter até 12 MB.");
  }

  const url = URL.createObjectURL(arquivo);
  const imagem = new Image();

  try {
    await new Promise((resolve, reject) => {
      imagem.onload = resolve;
      imagem.onerror = () => reject(
        new Error("Não foi possível abrir a fotografia.")
      );
      imagem.src = url;
    });

    const limite = 1200;

    const escala = Math.min(
      1,
      limite / Math.max(imagem.width, imagem.height)
    );

    const canvas = document.createElement("canvas");

    canvas.width = Math.round(imagem.width * escala);
    canvas.height = Math.round(imagem.height * escala);

    const contexto = canvas.getContext("2d");

    contexto.drawImage(
      imagem,
      0,
      0,
      canvas.width,
      canvas.height
    );

    let qualidade = 0.78;
    let blob = null;

    while (qualidade >= 0.35) {
      blob = await new Promise(resolve => {
        canvas.toBlob(resolve, "image/jpeg", qualidade);
      });

      if (blob && blob.size <= 430 * 1024) break;

      qualidade -= 0.08;
    }

    if (!blob || blob.size > 430 * 1024) {
      throw new Error(
        "A fotografia ficou muito grande. Escolha outra imagem."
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
    URL.revokeObjectURL(url);
  }
}

// ==========================================
// TEXTOS DO SITE
// ==========================================

function obterTextosPadrao() {
  const textos = {};

  document.querySelectorAll("[data-edit-key]").forEach(elemento => {
    const chave = elemento.dataset.editKey;

    if (chave) {
      textos[chave] = elemento.textContent.trim();
    }
  });

  return textos;
}

function aplicarTextos(textos = {}) {
  document.querySelectorAll("[data-edit-key]").forEach(elemento => {
    const chave = elemento.dataset.editKey;

    if (Object.prototype.hasOwnProperty.call(textos, chave)) {
      elemento.textContent = textos[chave];
    }
  });
}

function montarEditorTextos() {
  const editor = $("editor-textos");

  if (!editor) return;

  editor.replaceChildren();

  const textos = obterTextosPadrao();

  Object.entries(textos).forEach(([chave, valor]) => {
    const grupo = document.createElement("div");
    grupo.className = "editor-campo";

    const label = document.createElement("label");
    label.textContent = chave;

    const campo = document.createElement("textarea");
    campo.rows = 2;
    campo.value = valor;
    campo.dataset.textoEditor = chave;

    grupo.append(label, campo);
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

// ==========================================
// CORES, LOGOMARCA E INSTAGRAM
// ==========================================

function aplicarCores(cores = {}) {
  Object.entries(mapaCores).forEach(([chave, variavel]) => {
    if (cores[chave]) {
      document.documentElement.style.setProperty(
        variavel,
        cores[chave]
      );
    }
  });
}

function aplicarLogoInstagram(config = {}) {
  if (config.logoUrl && $("logo-site")) {
    $("logo-site").src = config.logoUrl;
  }

  if (config.instagramUrl) {
    ["link-instagram", "instagram-rodape"].forEach(id => {
      const elemento = $(id);

      if (elemento) {
        elemento.href = config.instagramUrl;
      }
    });
  }
}

async function carregarPersonalizacao() {
  try {
    const resultado = await getDoc(configRef);

    if (!resultado.exists()) return;

    const config = resultado.data();

    aplicarTextos(
      config.textosPadrao || config.textos || {}
    );

    aplicarCores(config.cores || {});
    aplicarLogoInstagram(config);

    if ($("editor-logo")) {
      $("editor-logo").value = config.logoUrl || "";
    }

    if ($("editor-instagram")) {
      $("editor-instagram").value = config.instagramUrl || "";
    }

    Object.entries(idsCores).forEach(([chave, id]) => {
      if ($(id) && config.cores?.[chave]) {
        $(id).value = config.cores[chave];
      }
    });

    montarEditorTextos();

  } catch (erro) {
    console.error("Erro ao carregar personalização:", erro);
  }
}

// Salvar personalização
$("salvar-personalizacao")?.addEventListener("click", async () => {
  if (!exigirAdmin()) return;

  try {
    const textos = lerEditorTextos();
    const cores = {};

    Object.entries(idsCores).forEach(([chave, id]) => {
      cores[chave] = $(id)?.value || "";
    });

    const logoUrl = $("editor-logo")?.value.trim() || "";
    const instagramUrl =
      $("editor-instagram")?.value.trim() || "";

    await setDoc(configRef, {
      textos,
      textosPadrao: textos,
      cores,
      logoUrl,
      instagramUrl,
      atualizadoEm: new Date().toISOString()
    }, { merge: true });

    aplicarTextos(textos);
    aplicarCores(cores);
    aplicarLogoInstagram({ logoUrl, instagramUrl });

    alert("Personalização salva com sucesso!");

  } catch (erro) {
    console.error(erro);
    alert("Erro ao salvar personalização: " + erro.message);
  }
});

// ==========================================
// CARTÕES DE PUBLICAÇÃO
// ==========================================

function criarCartao(item) {
  const card = document.createElement("article");
  card.className = "conteudo-card";

  const imagemFonte = item.imagemBase64 || item.imagemUrl;

  if (imagemFonte) {
    const imagem = document.createElement("img");
    imagem.src = imagemFonte;
    imagem.alt = item.titulo || "Fotografia do projeto";
    imagem.loading = "lazy";
    card.appendChild(imagem);
  }

  const categoria = document.createElement("span");
  categoria.className = "categoria-etiqueta";
  categoria.textContent = nomeCategoria(item.categoria);

  const titulo = document.createElement("h3");
  titulo.textContent = item.titulo || "Sem título";

  const descricao = document.createElement("p");
  descricao.textContent = item.descricao || "";

  const data = document.createElement("small");
  data.textContent = item.data || "";

  card.append(categoria, titulo, descricao, data);

  return card;
}

// ==========================================
// PUBLICAR CONTEÚDO
// ==========================================

formulario?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!exigirAdmin()) return;

  const botao = formulario.querySelector('button[type="submit"]');

  try {
    botao.disabled = true;
    botao.textContent = "Preparando publicação...";

    const titulo = $("titulo").value.trim();
    const descricao = $("descricao").value.trim();
    const categoria = $("categoria").value;
    const data = $("data").value.trim();

    if (!titulo || !descricao) {
      throw new Error("Preencha o título e a descrição.");
    }

    let imagemBase64 = "";
    let imagemUrl = $("imagemUrl").value.trim();

    const arquivo = $("imagemArquivo").files[0];

    if (arquivo) {
      imagemBase64 = await comprimirImagem(arquivo);
      imagemUrl = "";
    }

    botao.textContent = "Salvando conteúdo...";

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

    alert("Conteúdo publicado com sucesso!");

  } catch (erro) {
    console.error(erro);
    alert("Erro ao publicar: " + erro.message);

  } finally {
    botao.disabled = false;
    botao.textContent = "Publicar conteúdo";
  }
});

// ==========================================
// EDITAR PUBLICAÇÃO
// ==========================================

function criarFormularioEdicao(item) {
  const editor = document.createElement("div");
  editor.className = "editor-campo";

  const tituloEditor = document.createElement("h3");
  tituloEditor.textContent = "Editar publicação";

  const labelCategoria = document.createElement("label");
  labelCategoria.textContent = "Categoria";

  const categoria = document.createElement("select");
  preencherCategorias(categoria, item.categoria);

  const labelTitulo = document.createElement("label");
  labelTitulo.textContent = "Título";

  const titulo = document.createElement("input");
  titulo.value = item.titulo || "";
  titulo.maxLength = 150;

  const labelDescricao = document.createElement("label");
  labelDescricao.textContent = "Descrição";

  const descricao = document.createElement("textarea");
  descricao.value = item.descricao || "";
  descricao.rows = 4;
  descricao.maxLength = 5000;

  const labelData = document.createElement("label");
  labelData.textContent = "Data ou ano";

  const data = document.createElement("input");
  data.value = item.data || "";

  const labelFoto = document.createElement("label");
  labelFoto.textContent = "Substituir fotografia";

  const foto = document.createElement("input");
  foto.type = "file";
  foto.accept = "image/*";

  const salvar = document.createElement("button");
  salvar.type = "button";
  salvar.textContent = "Salvar alterações";

  const cancelar = document.createElement("button");
  cancelar.type = "button";
  cancelar.textContent = "Cancelar";

  cancelar.addEventListener("click", () => editor.remove());

  salvar.addEventListener("click", async () => {
    if (!exigirAdmin()) return;

    try {
      salvar.disabled = true;
      salvar.textContent = "Salvando...";

      const atualizacao = {
        categoria: categoria.value,
        titulo: titulo.value.trim(),
        descricao: descricao.value.trim(),
        data: data.value.trim(),
        atualizadoEm: new Date().toISOString()
      };

      if (!atualizacao.titulo || !atualizacao.descricao) {
        throw new Error("Preencha o título e a descrição.");
      }

      if (foto.files[0]) {
        atualizacao.imagemBase64 =
          await comprimirImagem(foto.files[0]);
        atualizacao.imagemUrl = "";
      }

      await updateDoc(
        doc(db, "conteudos", item.id),
        atualizacao
      );

      alert("Publicação atualizada com sucesso!");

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
    tituloEditor,
    labelCategoria,
    categoria,
    labelTitulo,
    titulo,
    labelDescricao,
    descricao,
    labelData,
    data,
    labelFoto,
    foto,
    salvar,
    cancelar
  );

  return editor;
}

// ==========================================
// EXCLUIR PUBLICAÇÃO
// ==========================================

async function excluirPublicacao(item) {
  if (!exigirAdmin()) return;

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

// ==========================================
// ORGANIZAR PUBLICAÇÕES
// ==========================================

async function moverPublicacao(indice, direcao) {
  if (!exigirAdmin()) return;

  const destino = indice + direcao;

  if (destino < 0 || destino >= itensAtuais.length) return;

  const copia = [...itensAtuais];

  [copia[indice], copia[destino]] =
    [copia[destino], copia[indice]];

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
    alert("Não foi possível alterar a ordem.");
  }
}

// ==========================================
// GERENCIAR PUBLICAÇÕES
// ==========================================

function montarListaAdministrativa(itens) {
  if (!lista || !ehAdministrador()) return;

  lista.replaceChildren();

  if (itens.length === 0) {
    lista.textContent = "Ainda não existem publicações.";
    return;
  }

  itens.forEach((item, indice) => {
    const card = criarCartao(item);

    const acoes = document.createElement("div");
    acoes.className = "acoes-publicacao";

    const editar = document.createElement("button");
    editar.type = "button";
    editar.textContent = "Editar";

    editar.addEventListener("click", () => {
      const editorAberto = card.querySelector(".editor-campo");

      if (editorAberto) {
        editorAberto.remove();
      } else {
        card.appendChild(criarFormularioEdicao(item));
      }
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
      moverPublicacao(indice, -1);
    });

    const descer = document.createElement("button");
    descer.type = "button";
    descer.textContent = "↓ Descer";
    descer.disabled = indice === itens.length - 1;

    descer.addEventListener("click", () => {
      moverPublicacao(indice, 1);
    });

    acoes.append(editar, excluir, subir, descer);
    card.appendChild(acoes);

    lista.appendChild(card);
  });
}

// ==========================================
// CARREGAR CONTEÚDOS DO FIRESTORE
// ==========================================

async function carregarConteudos() {
  try {
    const resultado = await getDocs(conteudosRef);

    const itens = resultado.docs.map(documento => ({
      id: documento.id,
      ...documento.data()
    }));

    itens.sort((a
