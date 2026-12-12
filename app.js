
import { auth, db } from "./firebase-config.js";

import {
  collection,
  addDoc,
  getDocs,
  doc,
  deleteDoc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// CONFIGURAÇÕES
const ADMIN_EMAIL = "sapiens.digital.steam@gmail.com";
const ADMIN_MODE = new URLSearchParams(location.search).get("admin") === "1";

const conteudosRef = collection(db, "conteudos");
const configuracaoRef = doc(db, "configuracoes", "site");

const formulario = document.getElementById("form-conteudo");
const lista = document.getElementById("lista-conteudos");
const loginForm = document.getElementById("login-form");
const painel = document.getElementById("painel-admin");
const areaLogin = document.getElementById("area-login");
const secaoAdmin = document.getElementById("administracao");
const linkAdmin = document.getElementById("link-admin");
const secaoGaleria = document.getElementById("galeria");
const editorTextos = document.getElementById("editor-textos");

let galeria = document.getElementById("galeria-conteudos");
let campoFoto = document.getElementById("imagemArquivo");

const textosPadrao = {
  nomeSite: "Portitech Sapiens",
  subtituloSite: "Educação STEAM",
  menuInicio: "Início",
  menuSobre: "Sobre",
  menuProjetos: "Projetos",
  menuTrajetoria: "Trajetória",
  menuGaleria: "Galeria",
  menuContato: "Contato",
  tituloInicio: "Conhecimento, tecnologia e inovação",
  textoInicio: "Uma trajetória construída por meio da educação, pesquisa e criatividade.",
  tituloSobre: "Sobre o Portitech Sapiens",
  textoSobre: "O Portitech Sapiens é um espaço digital dedicado a apresentar a história, as experiências e as conquistas do grupo. Um ambiente de valorização da educação STEAM, da ciência, da tecnologia e da inovação.",
  tituloProjetos: "Projetos",
  textoProjetos: "Conheça os projetos desenvolvidos pelo grupo.",
  tituloTrajetoria: "Nossa trajetória",
  textoTrajetoria: "Registros das etapas, experiências, participações, eventos e conquistas ao longo da caminhada.",
  tituloGaleria: "Galeria",
  textoGaleria: "Fotografias e registros das atividades do grupo.",
  tituloContato: "Contato",
  textoContato: "Entre em contato com o projeto pelo e-mail:",
  emailContato: "sapiens.digital.steam@gmail.com",
  textoInstagram: "Acompanhe também nossas atividades no Instagram:",
  botaoInstagram: "Instagram do Projeto",
  textoRodape: "Portitech Sapiens — Educação STEAM",
  fraseRodape: "Conhecimento, criatividade e inovação.",
  botaoInstagramRodape: "Acesse nosso Instagram"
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

// MOSTRAR PAINEL SOMENTE NO MODO ADMINISTRATIVO
if (secaoAdmin) {
  secaoAdmin.hidden = !ADMIN_MODE;
}

if (linkAdmin) {
  linkAdmin.hidden = !ADMIN_MODE;
}

// CRIAR CAMPO DE FOTOGRAFIA
function prepararCampoFoto() {
  if (!formulario) return;

  const campoImagem = document.getElementById("imagemUrl");
  const botao = formulario.querySelector("button");

  if (!campoFoto) {
    const rotulo = document.createElement("label");
    rotulo.htmlFor = "imagemArquivo";
    rotulo.textContent = "Adicionar fotografia do celular";

    campoFoto = document.createElement("input");
    campoFoto.id = "imagemArquivo";
    campoFoto.type = "file";
    campoFoto.accept = "image/*";
    campoFoto.setAttribute("aria-label", "Selecionar fotografia");

    if (campoImagem) {
      const rotuloImagem = formulario.querySelector(
        'label[for="imagemUrl"]'
      );

      formulario.insertBefore(rotulo, rotuloImagem || campoImagem);
      formulario.insertBefore(campoFoto, rotuloImagem || campoImagem);
    } else if (botao) {
      formulario.insertBefore(rotulo, botao);
      formulario.insertBefore(campoFoto, botao);
    } else {
      formulario.append(rotulo, campoFoto);
    }
  }
}

prepararCampoFoto();

// CRIAR GALERIA SE NECESSÁRIO
if (secaoGaleria && !galeria) {
  galeria = document.createElement("div");
  galeria.id = "galeria-conteudos";
  galeria.className = "conteudos";
  secaoGaleria.appendChild(galeria);
}

// COMPRIMIR FOTOGRAFIA
async function comprimirImagem(arquivo) {
  if (!arquivo || !arquivo.type.startsWith("image/")) {
    throw new Error("Selecione uma imagem válida.");
  }

  if (arquivo.size > 12 * 1024 * 1024) {
    throw new Error("Escolha uma imagem com até 12 MB.");
  }

  const imagem = new Image();
  const urlTemporaria = URL.createObjectURL(arquivo);

  try {
    await new Promise((resolve, reject) => {
      imagem.onload = resolve;
      imagem.onerror = () => reject(
        new Error("Não foi possível abrir a imagem.")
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
      throw new Error("Escolha uma fotografia menor.");
    }

    return await new Promise((resolve, reject) => {
      const leitor = new FileReader();

      leitor.onload = () => resolve(leitor.result);
      leitor.onerror = () => reject(
        new Error("Erro ao processar a fotografia.")
      );

      leitor.readAsDataURL(blob);
    });

  } finally {
    URL.revokeObjectURL(urlTemporaria);
  }
}

// APLICAR TEXTOS
function aplicarTextos(textos = {}) {
  document.querySelectorAll("[data-edit-key]").forEach(elemento => {
    const chave = elemento.dataset.editKey;

    if (Object.prototype.hasOwnProperty.call(textos, chave)) {
      elemento.textContent = textos[chave];
    }
  });
}

// APLICAR CORES
function aplicarCores(cores = {}) {
  const raiz = document.documentElement;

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
      raiz.style.setProperty(variavel, cores[chave]);
    }
  });
}

// APLICAR LOGOMARCA E INSTAGRAM
function aplicarImagensERedes(config = {}) {
  const logo = document.getElementById("logo-site");
  const instagram = document.getElementById("link-instagram");
  const instagramRodape = document.getElementById("instagram-rodape");

  if (logo && config.logo) {
    logo.src = config.logo;
  }

  if (instagram && config.instagram) {
    instagram.href = config.instagram;
  }

  if (instagramRodape && config.instagram) {
    instagramRodape.href = config.instagram;
  }
}

// CARREGAR PERSONALIZAÇÃO
async function carregarPersonalizacao() {
  try {
    const resultado = await getDoc(configuracaoRef);

    if (!resultado.exists()) return;

    const config = resultado.data();

    aplicarTextos(config.textos || {});
    aplicarCores(config.cores || {});
    aplicarImagensERedes(config);

    if (document.getElementById("editor-logo")) {
      document.getElementById("editor-logo").value = config.logo || "";
    }

    if (document.getElementById("editor-instagram")) {
      document.getElementById("editor-instagram").value =
        config.instagram || "";
    }

    const campos = {
      principal: "cor-principal",
      botoes: "cor-botoes",
      menu: "cor-menu",
      fundo: "cor-fundo",
      texto: "cor-texto",
      secoes: "cor-secoes",
      destaque: "cor-destaque"
    };

    Object.entries(campos).forEach(([chave, id]) => {
      const campo = document.getElementById(id);
      if (campo && config.cores?.[chave]) {
        campo.value = config.cores[chave];
      }
    });

    montarEditorTextos(config.textos || {});

  } catch (erro) {
    console.error("Erro ao carregar personalização:", erro);
  }
}

// MONTAR EDITOR DE TEXTOS
function montarEditorTextos(textos = {}) {
  if (!editorTextos) return;

  editorTextos.replaceChildren();

  Object.entries(textosPadrao).forEach(([chave, padrao]) => {
    const campo = document.createElement("div");
    campo.className = "editor-campo";

    const rotulo = document.createElement("label");
    rotulo.textContent = padrao;
    rotulo.htmlFor = "texto-" + chave;

    const entrada = chave.startsWith("texto") ||
      chave === "textoSobre" ||
      chave === "fraseRodape"
      ? document.createElement("textarea")
      : document.createElement("input");

    entrada.id = "texto-" + chave;
    entrada.dataset.textKey = chave;
    entrada.value = textos[chave] ?? padrao;

    campo.append(rotulo, entrada);
    editorTextos.appendChild(campo);
  });
}

// SALVAR PERSONALIZAÇÃO
const botaoSalvar = document.getElementById("salvar-personalizacao");

if (botaoSalvar) {
  botaoSalvar.addEventListener("click", async () => {
    if (!ehAdministrador(auth.currentUser)) {
      alert("Somente o administrador pode salvar alterações.");
      return;
    }

    try {
      const textos = {};

      document.querySelectorAll("[data-text-key]").forEach(campo => {
        textos[campo.dataset.textKey] = campo.value.trim();
      });

      const cores = {
        principal: document.getElementById("cor-principal")?.value || coresPadrao.principal,
        botoes: document.getElementById("cor-botoes")?.value || coresPadrao.botoes,
        menu: document.getElementById("cor-menu")?.value || coresPadrao.menu,
        fundo: document.getElementById("cor-fundo")?.value || coresPadrao.fundo,
        texto: document.getElementById("cor-texto")?.value || coresPadrao.texto,
        secoes: document.getElementById("cor-secoes")?.value || coresPadrao.secoes,
        destaque: document.getElementById("cor-destaque")?.value || coresPadrao.destaque
      };

      const logo = document.getElementById("editor-logo")?.value.trim() || "";
      const instagram = document.getElementById("editor-instagram")?.value.trim() || "";

      if (logo && !/^https?:\/\//i.test(logo)) {
        alert("Informe um endereço válido para a logomarca.");
        return;
      }

      if (instagram && !/^https?:\/\//i.test(instagram)) {
        alert("Informe um endereço válido para o Instagram.");
        return;
      }

      botaoSalvar.disabled = true;
      botaoSalvar.textContent = "Salvando...";

      await setDoc(configuracaoRef, {
        textos,
        cores,
        logo,
        instagram,
        atualizadoEm: new Date().toISOString()
      }, { merge: true });

      aplicarTextos(textos);
      aplicarCores(cores);
      aplicarImagensERedes({ logo, instagram });

      alert("Personalização salva com sucesso!");

    } catch (erro) {
      console.error(erro);
      alert("Erro ao salvar personalização: " + erro.message);

    } finally {
      botaoSalvar.disabled = false;
      botaoSalvar.textContent = "Salvar e publicar personalização";
    }
  });
}

// CRIAR CARTÃO DE CONTEÚDO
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

// CARREGAR CONTEÚDOS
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

    // GALERIA PÚBLICA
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

    // LISTA ADMINISTRATIVA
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

// LOGIN ADMINISTRATIVO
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
        alert("Acesso não autorizado. Verifique o e-mail e a confirmação da conta.");
        return;
      }

      await carregarPersonalizacao();
      await carregarConteudos();

      alert("Acesso administrativo autorizado!");

    } catch (erro) {
      console.error(erro);
      alert("Erro ao entrar: " + erro.message);
    }
  });
}

// PUBLICAR CONTEÚDO
if (formulario) {
  formulario.addEventListener("submit", async event => {
    event.preventDefault();

    if (!ehAdministrador(auth.currentUser)) {
      alert("Acesso não autorizado.");
      return;
    }

    const botao = formulario.querySelector("button");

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

      if (botao) {
        botao.textContent = "Salvando conteúdo...";
      }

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
}

// INICIALIZAÇÃO E AUTENTICAÇÃO
onAuthStateChanged(auth, async user => {
  if (user) {
    try {
      await reload(user);
    } catch (erro) {
      console.error("Erro ao atualizar usuário:", erro);
    }
  }

  const autorizado = ehAdministrador(user);

  if (secaoAdmin) {
    secaoAdmin.hidden = !ADMIN_MODE;
  }

  if (painel) {
    painel.hidden = !ADMIN_MODE || !autorizado;
  }

  if (areaLogin) {
    areaLogin.hidden = !ADMIN_MODE || autorizado;
  }

  await carregarPersonalizacao();
  await carregarConteudos();
});

// SAIR DO PAINEL
window.sairAdmin = async () => {
  await signOut(auth);
  window.location.href = window.location.pathname;
};
  
