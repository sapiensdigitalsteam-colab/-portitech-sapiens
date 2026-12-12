
import { auth, db } from "./firebase-config.js";

import {
  collection, addDoc, getDocs, doc, deleteDoc,
  getDoc, setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
  onAuthStateChanged, signInWithEmailAndPassword,
  signOut, reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const ADMIN_EMAIL = "sapiens.digital.steam@gmail.com";
const ADMIN_MODE = new URLSearchParams(location.search).get("admin") === "1";

const conteudosRef = collection(db, "conteudos");
const configuracaoRef = doc(db, "configuracoes", "site");

const $ = id => document.getElementById(id);
const secaoAdmin = $("administracao");
const areaLogin = $("area-login");
const painel = $("painel-admin");
const loginForm = $("login-form");
const formulario = $("form-conteudo");
const lista = $("lista-conteudos");
const publico = $("conteudos-publicos");

const coresPadrao = {
  principal:"#315C45",
  botoes:"#315C45",
  menu:"#DCE7D9",
  fundo:"#EAF0E6",
  texto:"#294536",
  secoes:"#FFFFFF",
  destaque:"#66866A"
};

const textosPadrao = {
  nomeSite:"Portitech Sapiens",
  subtituloSite:"Educação STEAM",
  menuInicio:"Início",
  menuSobre:"Sobre",
  menuProjetos:"Projetos",
  menuTrajetoria:"Trajetória",
  menuGaleria:"Galeria",
  menuContato:"Contato",
  tituloInicio:"Conhecimento, tecnologia e inovação",
  textoInicio:"Uma trajetória construída por meio da educação, pesquisa e criatividade.",
  tituloSobre:"Sobre o Portitech Sapiens",
  textoSobre:"O Portitech Sapiens é um espaço digital dedicado a apresentar a história, as experiências e as conquistas do grupo. Um ambiente de valorização da educação STEAM, da ciência, da tecnologia e da inovação.",
  tituloProjetos:"Projetos",
  textoProjetos:"Conheça os projetos desenvolvidos pelo grupo.",
  tituloTrajetoria:"Nossa trajetória",
  textoTrajetoria:"Registros das etapas, experiências, participações, eventos e conquistas ao longo da caminhada.",
  tituloGaleria:"Galeria",
  textoGaleria:"Fotografias e registros das atividades do grupo.",
  tituloContato:"Contato",
  textoContato:"Entre em contato com o projeto pelo e-mail:",
  emailContato:"sapiens.digital.steam@gmail.com",
  textoInstagram:"Acompanhe também nossas atividades no Instagram:",
  botaoInstagram:"Instagram do Projeto",
  textoRodape:"Portitech Sapiens — Educação STEAM",
  fraseRodape:"Conhecimento, criatividade e inovação.",
  botaoInstagramRodape:"Acesse nosso Instagram"
};

const nomesCores = {
  principal:"cor-principal",
  botoes:"cor-botoes",
  menu:"cor-menu",
  fundo:"cor-fundo",
  texto:"cor-texto",
  secoes:"cor-secoes",
  destaque:"cor-destaque"
};

function ehAdministrador(user) {
  return Boolean(
    user &&
    user.email?.toLowerCase() === ADMIN_EMAIL &&
    user.emailVerified
  );
}

function aplicarCores(cores = {}) {
  const mapa = {
    principal:"--verde-principal",
    botoes:"--verde-botoes",
    menu:"--verde-menu",
    fundo:"--fundo-pagina",
    texto:"--cor-texto",
    secoes:"--cor-secoes",
    destaque:"--cor-destaque"
  };

  Object.entries(mapa).forEach(([chave, variavel]) => {
    document.documentElement.style.setProperty(
      variavel,
      cores[chave] || coresPadrao[chave]
    );
  });
}

function aplicarTextos(textos = {}) {
  document.querySelectorAll("[data-edit-key]").forEach(elemento => {
    const chave = elemento.dataset.editKey;
    if (Object.prototype.hasOwnProperty.call(textos, chave)) {
      elemento.textContent = textos[chave];
    }
  });
}

async function carregarPersonalizacao() {
  try {
    const resultado = await getDoc(configuracaoRef);
    const dados = resultado.exists() ? resultado.data() : {};

    aplicarTextos(dados.textos || {});
    aplicarCores(dados.cores || {});

    if (dados.logo) $("logo-site").src = dados.logo;

    if (dados.instagram) {
      $("link-instagram").href = dados.instagram;
      $("instagram-rodape").href = dados.instagram;
    }

    return dados;
  } catch (erro) {
    console.error("Erro ao carregar personalização:", erro);
    return {};
  }
}

function montarEditorTextos(textos = {}) {
  const editor = $("editor-textos");
  if (!editor) return;

  editor.replaceChildren();

  Object.entries(textosPadrao).forEach(([chave, padrao]) => {
    const bloco = document.createElement("div");
    bloco.className = "editor-campo";

    const label = document.createElement("label");
    label.textContent = chave;

    const campo = document.createElement(
      padrao.length > 100 ? "textarea" : "input"
    );

    campo.dataset.textoKey = chave;
    campo.value = textos[chave] ?? padrao;

    if (campo.tagName === "TEXTAREA") campo.rows = 4;

    const ajuda = document.createElement("small");
    ajuda.textContent = "Texto que aparece no site público.";

    bloco.append(label, campo, ajuda);
    editor.appendChild(bloco);
  });
}

function carregarCamposConfiguracao(dados = {}) {
  $("editor-logo").value = dados.logo || $("logo-site").src;
  $("editor-instagram").value =
    dados.instagram || $("link-instagram").href;

  Object.entries(nomesCores).forEach(([chave, id]) => {
    $(id).value = dados.cores?.[chave] || coresPadrao[chave];
  });

  montarEditorTextos(dados.textos || {});
}

async function salvarPersonalizacao() {
  if (!ehAdministrador(auth.currentUser)) {
    alert("Somente o administrador pode salvar alterações.");
    return;
  }

  const textos = {};

  document.querySelectorAll("[data-texto-key]").forEach(campo => {
    textos[campo.dataset.textoKey] = campo.value;
  });

  const cores = {};

  Object.entries(nomesCores).forEach(([chave, id]) => {
    cores[chave] = $(id).value;
  });

  const logo = $("editor-logo").value.trim();
  const instagram = $("editor-instagram").value.trim();

  if (logo && !/^https?:\/\//i.test(logo)) {
    alert("Informe um endereço válido para a logomarca.");
    return;
  }

  if (!/^https:\/\/(www\.)?instagram\.com\//i.test(instagram)) {
    alert("Informe um endereço válido do Instagram.");
    return;
  }

  try {
    await setDoc(configuracaoRef, {
      textos,
      cores,
      logo,
      instagram,
      atualizadoEm: new Date().toISOString()
    }, { merge:true });

    aplicarTextos(textos);
    aplicarCores(cores);
    $("logo-site").src = logo;
    $("link-instagram").href = instagram;
    $("instagram-rodape").href = instagram;

    alert("Personalização salva e publicada com sucesso!");
  } catch (erro) {
    console.error(erro);
    alert("Não foi possível salvar: " + erro.message);
  }
}

function criarCartao(item) {
  const card = document.createElement("article");
  card.className = "conteudo-card";

  if (item.imagemUrl) {
    const imagem = document.createElement("img");
    imagem.src = item.imagemUrl;
    imagem.alt = item.titulo || "Imagem do projeto";
    imagem.loading = "lazy";
    card.appendChild(imagem);
  }

  const titulo = document.createElement("h3");
  titulo.textContent = item.titulo || "Sem título";

  const descricao = document.createElement("p");
  descricao.textContent = item.descricao || "";

  const data = document.createElement("small");
  data.textContent = item.data || "";

  card.append(titulo, descricao, data);
  return card;
}

async function carregarConteudos() {
  try {
    const resultado = await getDocs(conteudosRef);
    const itens = resultado.docs.map(item => ({
      id:item.id,
      ...item.data()
    }));

    itens.sort((a,b) =>
      String(b.criadoEm || "").localeCompare(String(a.criadoEm || ""))
    );

    publico.replaceChildren();

    if (!itens.length) {
      publico.textContent = "Ainda não há conteúdos publicados.";
    }

    const categorias = [...new Set(itens.map(i => i.categoria || "outros"))];

    categorias.forEach(categoria => {
      const grupo = document.createElement("div");
      const tituloGrupo = document.createElement("h3");
      tituloGrupo.textContent = ({
        projetos:"Projetos",
        eventos:"Eventos",
        premiacoes:"Premiações",
        participacoes:"Participações",
        viagens:"Viagens"
      })[categoria] || categoria;

      const grade = document.createElement("div");
      grade.className = "conteudos";

      itens.filter(i => i.categoria === categoria)
        .forEach(i => grade.appendChild(criarCartao(i)));

      grupo.append(tituloGrupo, grade);
      publico.appendChild(grupo);
    });

    const galeria = $("galeria-conteudos");
    galeria.replaceChildren();

    const fotografias = itens.filter(i => i.imagemUrl);

    if (!fotografias.length) {
      galeria.textContent = "As fotografias publicadas aparecerão aqui.";
    }

    fotografias.forEach(i => {
      const card = document.createElement("article");
      card.className = "conteudo-card";
      const img = document.createElement("img");
      img.src = i.imagemUrl;
      img.alt = i.titulo || "Fotografia do projeto";
      const titulo = document.createElement("h3");
      titulo.textContent = i.titulo || "Registro";
      card.append(img, titulo);
      galeria.appendChild(card);
    });

    lista.replaceChildren();

    if (ehAdministrador(auth.currentUser)) {
      itens.forEach(i => {
        const card = criarCartao(i);
        const excluir = document.createElement("button");
        excluir.textContent = "Excluir";
        excluir.className = "botao-excluir";

        excluir.addEventListener("click", async () => {
          if (!ehAdministrador(auth.currentUser)) return;
          if (!confirm("Deseja excluir este conteúdo?")) return;

          try {
            await deleteDoc(doc(db, "conteudos", i.id));
            await carregarConteudos();
          } catch (erro) {
            alert("Erro ao excluir: " + erro.message);
          }
        });

        card.appendChild(excluir);
        lista.appendChild(card);
      });
    }
  } catch (erro) {
    console.error(erro);
    publico.textContent = "Não foi possível carregar os conteúdos.";
  }
}

// O painel só aparece no endereço administrativo.
secaoAdmin.hidden = !ADMIN_MODE;
$("link-admin").hidden = !ADMIN_MODE;

onAuthStateChanged(auth, async user => {
  if (user) {
    try { await reload(user); } catch (e) { console.error(e); }
  }

  const autorizado = ADMIN_MODE && ehAdministrador(user);

  secaoAdmin.hidden = !ADMIN_MODE;
  areaLogin.hidden = !ADMIN_MODE || autorizado;
  painel.hidden = !autorizado;

  const dados = await carregarPersonalizacao();

  if (autorizado) carregarCamposConfiguracao(dados);

  await carregarConteudos();
});

loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!ADMIN_MODE) return;

  try {
    const resultado = await signInWithEmailAndPassword(
      auth,
      $("email").value.trim(),
      $("senha").value
    );

    await reload(resultado.user);

    if (!ehAdministrador(resultado.user)) {
      await signOut(auth);
      alert("Conta não autorizada ou e-mail não verificado.");
      return;
    }

    alert("Login administrativo realizado!");
  } catch (erro) {
    alert("Erro ao entrar: " + erro.message);
  }
});

formulario.addEventListener("submit", async event => {
  event.preventDefault();

  if (!ehAdministrador(auth.currentUser)) {
    alert("Acesso não autorizado.");
    return;
  }

  try {
    await addDoc(conteudosRef, {
      categoria:$("categoria").value,
      titulo:$("titulo").value.trim(),
      descricao:$("descricao").value.trim(),
      data:$("data").value.trim(),
      imagemUrl:$("imagemUrl").value.trim(),
      criadoEm:new Date().toISOString()
    });

    formulario.reset();
    await carregarConteudos();
    alert("Conteúdo publicado!");
  } catch (erro) {
    alert("Erro ao publicar: " + erro.message);
  }
});

$("salvar-personalizacao").addEventListener(
  "click",
  salvarPersonalizacao
);

window.sairAdmin = async () => {
  await signOut(auth);
  location.href = location.pathname;
};

carregarPersonalizacao();
    
