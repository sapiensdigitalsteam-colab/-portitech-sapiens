
import { auth, db } from "./firebase-config.js";
import {
  collection, addDoc, getDocs, doc, deleteDoc, updateDoc, getDoc, setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  onAuthStateChanged, signInWithEmailAndPassword, signOut, reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// PORTITECH SAPIENS — aplicação principal
const ADMIN_EMAIL = "sapiens.digital.steam@gmail.com";
const conteudosRef = collection(db, "conteudos");
const configRef = doc(db, "configuracoes", "site");
const $ = id => document.getElementById(id);
const ADMIN_MODE = new URLSearchParams(location.search).get("admin") === "1";

const formulario = $("form-conteudo");
const loginForm = $("login-form");
const lista = $("lista-conteudos");
const painel = $("painel-admin");
const areaLogin = $("area-login");
const secaoAdmin = $("administracao");
const publico = $("conteudos-publicos");
const galeria = $("galeria-conteudos");
const linkAdmin = $("link-admin");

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

let itensAtuais = [];
let personalizacaoAtual = {};

function ehAdministrador(user = auth.currentUser) {
  return Boolean(
    user &&
    user.email?.trim().toLowerCase() === ADMIN_EMAIL &&
    user.emailVerified === true
  );
}

function exigirAdmin() {
  if (!ADMIN_MODE || !ehAdministrador()) {
    alert("Acesso administrativo não autorizado.");
    return false;
  }
  return true;
}

function nomeCategoria(valor) {
  return categorias.find(c => c.valor === valor)?.nome ||
    categoriasAntigas[valor] ||
    valor ||
    "Outros";
}

function preencherCategorias(select, atual = "") {
  if (!select) return;

  select.replaceChildren();

  categorias.forEach(c => {
    const option = document.createElement("option");
    option.value = c.valor;
    option.textContent = c.nome;
    select.appendChild(option);
  });

  if (atual && !categorias.some(c => c.valor === atual)) {
    const option = document.createElement("option");
    option.value = atual;
    option.textContent = nomeCategoria(atual);
    select.appendChild(option);
  }

  if (atual) select.value = atual;
}

async function comprimirImagem(arquivo) {
  if (!arquivo || !arquivo.type.startsWith("image/")) {
    throw new Error("Selecione uma fotografia válida.");
  }

  if (arquivo.size > 12 * 1024 * 1024) {
    throw new Error("A imagem original deve ter até 12 MB.");
  }

  const url = URL.createObjectURL(arquivo);

  try {
    const imagem = new Image();

    await new Promise((resolve, reject) => {
      imagem.onload = resolve;
      imagem.onerror = () =>
        reject(new Error("Não foi possível abrir a fotografia."));
      imagem.src = url;
    });

    const escala = Math.min(
      1,
      1200 / Math.max(imagem.width, imagem.height)
    );

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(imagem.width * escala));
    canvas.height = Math.max(1, Math.round(imagem.height * escala));

    const contexto = canvas.getContext("2d");

    if (!contexto) {
      throw new Error("Não foi possível processar a imagem.");
    }

    contexto.drawImage(
      imagem,
      0,
      0,
      canvas.width,
      canvas.height
    );

    let qualidade = 0.78;
    let blob = null;

    while (qualidade >= 0.30) {
      blob = await new Promise(resolve =>
        canvas.toBlob(resolve, "image/jpeg", qualidade)
      );

      if (blob && blob.size <= 430 * 1024) break;

      qualidade -= 0.08;
    }

    if (!blob || blob.size > 430 * 1024) {
      throw new Error(
        "A imagem ficou muito grande. Escolha outra fotografia."
      );
    }

    return await new Promise((resolve, reject) => {
      const leitor = new FileReader();

      leitor.onload = () => resolve(leitor.result);
      leitor.onerror = () =>
        reject(new Error("Não foi possível processar a fotografia."));

      leitor.readAsDataURL(blob);
    });

  } finally {
    URL.revokeObjectURL(url);
  }
}

function obterTextosPadrao() {
  const textos = {};

  document.querySelectorAll("[data-edit-key]").forEach(el => {
    if (el.dataset.editKey) {
      textos[el.dataset.editKey] = el.textContent.trim();
    }
  });

  return textos;
}

function aplicarTextos(textos = {}) {
  document.querySelectorAll("[data-edit-key]").forEach(el => {
    const chave = el.dataset.editKey;

    if (Object.prototype.hasOwnProperty.call(textos, chave)) {
      el.textContent = textos[chave];
    }
  });
}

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
      const el = $(id);
      if (el) el.href = config.instagramUrl;
    });
  }
}

async function carregarPersonalizacao() {
  try {
    const snap = await getDoc(configRef);

    if (!snap.exists()) return;

    personalizacaoAtual = snap.data() || {};

    aplicarTextos(
      personalizacaoAtual.textosPadrao ||
      personalizacaoAtual.textos ||
      {}
    );

    aplicarCores(personalizacaoAtual.cores || {});
    aplicarLogoInstagram(personalizacaoAtual);

    if ($("editor-logo")) {
      $("editor-logo").value = personalizacaoAtual.logoUrl || "";
    }

    if ($("editor-instagram")) {
      $("editor-instagram").value =
        personalizacaoAtual.instagramUrl || "";
    }

    Object.entries(idsCores).forEach(([chave, id]) => {
      if ($(id) && personalizacaoAtual.cores?.[chave]) {
        $(id).value = personalizacaoAtual.cores[chave];
      }
    });

  } catch (erro) {
    console.error("Erro ao carregar personalização:", erro);
  }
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

$("salvar-personalizacao")?.addEventListener("click", async () => {
  if (!exigirAdmin()) return;

  try {
    const textos = lerEditorTextos();
    const cores = {};

    Object.entries(idsCores).forEach(([chave, id]) => {
      cores[chave] = $(id)?.value || "";
    });

    const logoUrl = $("editor-logo")?.value.trim() || "";
    const instagramUrl = $("editor-instagram")?.value.trim() || "";

    if (logoUrl && !/^https?:\/\//i.test(logoUrl)) {
      throw new Error("Informe um endereço válido para a logomarca.");
    }

    if (instagramUrl && !/^https?:\/\//i.test(instagramUrl)) {
      throw new Error("Informe um endereço válido para o Instagram.");
    }

    await setDoc(
      configRef,
      {
        textos,
        textosPadrao: textos,
        cores,
        logoUrl,
        instagramUrl,
        atualizadoEm: new Date().toISOString()
      },
      { merge: true }
    );

    aplicarTextos(textos);
    aplicarCores(cores);
    aplicarLogoInstagram({ logoUrl, instagramUrl });

    alert("Personalização salva com sucesso!");

  } catch (erro) {
    console.error(erro);
    alert("Erro ao salvar personalização: " + erro.message);
  }
});

function criarCartao(item) {
  const card = document.createElement("article");
  card.className = "conteudo-card";

  const imagemFonte = item.imagemBase64 || item.imagemUrl;

  if (imagemFonte) {
    const imagem = document.createElement("img");
    imagem.src = imagemFonte;
    imagem.alt = item.titulo || "Fotografia do Portitech Sapiens";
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


const formularioConteudo = formulario;

formularioConteudo?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!exigirAdmin()) return;

  const botao = formularioConteudo.querySelector(
    'button[type="submit"]'
  );

  try {
    if (botao) {
      botao.disabled = true;
      botao.textContent = "Preparando publicação...";
    }

    const titulo = $("titulo").value.trim();
    const descricao = $("descricao").value.trim();
    const categoria = $("categoria").value;
    const data = $("data").value.trim();

    if (!titulo || !descricao) {
      throw new Error("Preencha o título e a descrição.");
    }

    let imagemBase64 = "";
    let imagemUrl = $("imagemUrl").value.trim();

    const arquivo = $("imagemArquivo").files?.[0];

    if (arquivo) {
      imagemBase64 = await comprimirImagem(arquivo);
      imagemUrl = "";
    }

    if (imagemUrl && !/^https?:\/\//i.test(imagemUrl)) {
      throw new Error("Informe um link de imagem válido.");
    }

    if (botao) botao.textContent = "Salvando conteúdo...";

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

    formularioConteudo.reset();

    await carregarConteudos();

    alert("Conteúdo publicado com sucesso!");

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

  const aviso = document.createElement("small");
  aviso.textContent =
    "Se não selecionar uma nova imagem, a fotografia atual será mantida.";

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

      if (foto.files?.[0]) {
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
    aviso,
    foto,
    salvar,
    cancelar
  );

  return editor;
}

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
    alert("Não foi possível alterar a ordem: " + erro.message);
  }
}

function montarListaAdministrativa(itens) {
  if (!lista || !ehAdministrador()) return;

  lista.replaceChildren();

  if (!itens.length) {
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
      const aberto = card.querySelector(".editor-campo");

      if (aberto) {
        aberto.remove();
      } else {
        card.appendChild(criarFormularioEdicao(item));
      }
    });

    const excluir = document.createElement("button");
    excluir.type = "button";
    excluir.textContent = "Excluir";
    excluir.className = "botao-excluir";

    excluir.addEventListener("click", () =>
      excluirPublicacao(item)
    );

    const subir = document.createElement("button");
    subir.type = "button";
    subir.textContent = "↑ Subir";
    subir.disabled = indice === 0;

    subir.addEventListener("click", () =>
      moverPublicacao(indice, -1)
    );

    const descer = document.createElement("button");
    descer.type = "button";
    descer.textContent = "↓ Descer";
    descer.disabled = indice === itens.length - 1;

    descer.addEventListener("click", () =>
      moverPublicacao(indice, 1)
    );

    acoes.append(editar, excluir, subir, descer);
    card.appendChild(acoes);
    lista.appendChild(card);
  });
}

async function carregarConteudos() {
  try {
    const resultado = await getDocs(conteudosRef);

    const itens = resultado.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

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

    if (publico) {
      publico.replaceChildren();

      if (!itens.length) {
        publico.textContent =
          "Ainda não há conteúdos publicados.";
      }

      categorias.forEach(categoria => {
        const grupoItens = itens.filter(
          item => item.categoria === categoria.valor
        );

        if (!grupoItens.length) return;

        const grupo = document.createElement("div");
        grupo.className = "grupo-categoria";

        const tituloGrupo = document.createElement("h3");
        tituloGrupo.textContent = categoria.nome;

        const grade = document.createElement("div");
        grade.className = "conteudos";

        grupoItens.forEach(item => {
          grade.appendChild(criarCartao(item));
        });

          } catch (erro) {
    console.error("Erro ao carregar conteúdos:", erro);

    if (publico) {
      publico.textContent =
        "Não foi possível carregar os conteúdos. Tente novamente mais tarde.";
    }

    if (galeria) {
      galeria.textContent =
        "Não foi possível carregar a galeria.";
    }
  }

      const antigas = itens.filter(
        item => !categorias.some(c => c.valor === item.categoria)
      );

      if (antigas.length) {
        const grupo = document.createElement("div");
        grupo.className = "grupo-categoria";

        const tituloGrupo = document.createElement("h3");
        tituloGrupo.textContent = "Outros registros";

        const grade = document.createElement("div");
        grade.className = "conteudos";

        antigas.forEach(item => {
          grade.appendChild(criarCartao(item));
        });

        grupo.append(tituloGrupo, grade);
        publico.appendChild(grupo);
      }
    }

    if (galeria) {
      galeria.replaceChildren();

      const comImagem = itens.filter(
        item => item.imagemBase64 || item.imagemUrl
      );

      if (!comImagem.length) {
        galeria.textContent =
          "Ainda não há fotografias publicadas.";
      } else {
        comImagem.forEach(item => {
          galeria.appendChild(criarCartao(item));
        });
      }
    }

    if (ehAdministrador()) {
      montarListaAdministrativa(itens);
    }

  } grupo.append(tituloGrupo, grade);
publico.appendChild(grupo);
    if (publico) {
      publico.textContent =
        "Não foi possível carregar os conteúdos. Tente novamente mais tarde.";
    }

    if (galeria) {
      galeria.textContent =
        "Não foi possível carregar a galeria.";
    }
  }
}

// A área administrativa só é mostrada no endereço com ?admin=1.
if (secaoAdmin) {
  secaoAdmin.hidden = !ADMIN_MODE;
}

if (linkAdmin) {
  linkAdmin.hidden = true;
}

preencherCategorias($("categoria"));

loginForm?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!ADMIN_MODE) return;

  const email = $("email").value.trim().toLowerCase();
  const senha = $("senha").value;

  if (email !== ADMIN_EMAIL) {
    alert("Este e-mail não está autorizado.");
    return;
  }

  const botao = loginForm.querySelector(
    'button[type="submit"]'
  );

  try {
    if (botao) {
      botao.disabled = true;
      botao.textContent = "Entrando...";
    }

    const credencial = await signInWithEmailAndPassword(
      auth,
      email,
      senha
    );

    await reload(credencial.user);

    if (!ehAdministrador(credencial.user)) {
      await signOut(auth);

      throw new Error(
        "O e-mail precisa estar verificado para acessar o painel."
      );
    }

    loginForm.reset();

  } catch (erro) {
    console.error("Erro no login:", erro);
    alert("Não foi possível entrar: " + erro.message);

  } finally {
    if (botao) {
      botao.disabled = false;
      botao.textContent = "Entrar";
    }
  }
});

$("botao-sair")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    location.href = location.pathname;

  } catch (erro) {
    console.error(erro);
    alert("Não foi possível sair: " + erro.message);
  }
});

onAuthStateChanged(auth, async user => {
  const autorizado = ADMIN_MODE && ehAdministrador(user);

  if (areaLogin) {
    areaLogin.hidden = autorizado;
  }

  if (painel) {
    painel.hidden = !autorizado;
  }

  if (linkAdmin) {
    linkAdmin.hidden = !autorizado;
  }

  if (autorizado) {
    await carregarPersonalizacao();
    montarEditorTextos();
    preencherCategorias($("categoria"));
    await carregarConteudos();
  }
});

// Visitantes também recebem a personalização e os conteúdos públicos.
await carregarPersonalizacao();
await carregarConteudos();

console.log("Portitech Sapiens carregado com sucesso.");
    
