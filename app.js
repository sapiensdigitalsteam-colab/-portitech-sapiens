
import { auth, db } from "./firebase-config.js";

import {
  collection,
  addDoc,
  getDocs,
  doc,
  deleteDoc,
  query,
  orderBy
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

function ehAdministrador(user) {
  return (
    user &&
    user.email?.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    user.emailVerified === true
  );
}

// Controlar acesso ao painel
onAuthStateChanged(auth, async user => {
  const painel = document.getElementById("painel-admin");
  const login = document.getElementById("area-login");

  if (user) {
    try {
      await reload(user);
    } catch (erro) {
      console.error("Erro ao atualizar usuário:", erro);
    }
  }

  const autorizado = ehAdministrador(user);

  if (painel) painel.hidden = !autorizado;
  if (login) login.hidden = autorizado;

  if (autorizado) {
    carregarConteudos();
  }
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

        if (resultado.user.email !== ADMIN_EMAIL) {
          alert("O e-mail utilizado não corresponde ao administrador cadastrado.");
        } else {
          alert("Seu e-mail ainda não está confirmado no Firebase.");
        }

        return;
      }

      alert("Acesso administrativo autorizado!");
    } catch (erro) {
      console.error("Erro no login:", erro);
      alert("Erro ao entrar: " + erro.message);
    }
  });
}

// Cadastrar conteúdo
if (formulario) {
  formulario.addEventListener("submit", async event => {
    event.preventDefault();

    if (!ehAdministrador(auth.currentUser)) {
      alert("Acesso não autorizado.");
      return;
    }

    const categoria = document.getElementById("categoria").value;
    const titulo = document.getElementById("titulo").value;
    const descricao = document.getElementById("descricao").value;
    const data = document.getElementById("data").value;

    try {
      await addDoc(conteudosRef, {
        categoria,
        titulo,
        descricao,
        data,
        criadoEm: new Date().toISOString()
      });

      formulario.reset();
      carregarConteudos();

      alert("Conteúdo publicado com sucesso!");
    } catch (erro) {
      alert("Erro ao publicar: " + erro.message);
    }
  });
}

// Carregar conteúdos
async function carregarConteudos() {
  if (!lista) return;

  try {
    const consulta = query(
      conteudosRef,
      orderBy("criadoEm", "desc")
    );

    const resultado = await getDocs(consulta);

    lista.innerHTML = "";

    resultado.forEach(item => {
      const dados = item.data();

      const elemento = document.createElement("article");
      elemento.className = "conteudo";

      const categoria = document.createElement("small");
      categoria.textContent = dados.categoria || "";

      const titulo = document.createElement("h3");
      titulo.textContent = dados.titulo || "";

      const descricao = document.createElement("p");
      descricao.textContent = dados.descricao || "";

      const data = document.createElement("p");
      data.textContent = dados.data || "";

      const botaoExcluir = document.createElement("button");
      botaoExcluir.textContent = "Excluir";

      botaoExcluir.addEventListener("click", async () => {
        if (!ehAdministrador(auth.currentUser)) {
          alert("Acesso não autorizado.");
          return;
        }

        if (confirm("Deseja realmente excluir este conteúdo?")) {
          try {
            await deleteDoc(doc(db, "conteudos", item.id));
            carregarConteudos();
          } catch (erro) {
            alert("Erro ao excluir: " + erro.message);
          }
        }
      });

      elemento.append(
        categoria,
        titulo,
        descricao,
        data,
        botaoExcluir
      );

      lista.appendChild(elemento);
    });

  } catch (erro) {
    console.error("Erro ao carregar conteúdos:", erro);
    lista.textContent = "Não foi possível carregar os conteúdos.";
  }
}

// Sair do painel
window.sairAdmin = async () => {
  await signOut(auth);
};
  
