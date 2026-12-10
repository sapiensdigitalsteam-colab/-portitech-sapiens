
import { auth, db } from "./firebase-config.js";

import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const ADMIN_EMAIL = "sapiens.digital.steam@gmail.com";

const conteudosRef = collection(db, "conteudos");

const formulario = document.getElementById("form-conteudo");
const lista = document.getElementById("lista-conteudos");
const loginForm = document.getElementById("login-form");

function ehAdministrador(user) {
  return user &&
    user.email === ADMIN_EMAIL &&
    user.emailVerified === true;
}

onAuthStateChanged(auth, user => {
  const painel = document.getElementById("painel-admin");
  const login = document.getElementById("area-login");

  if (painel) painel.hidden = !ehAdministrador(user);
  if (login) login.hidden = !!ehAdministrador(user);

  if (ehAdministrador(user)) carregarConteudos();
});

if (loginForm) {
  loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    const email = document.getElementById("email").value;
    const senha = document.getElementById("senha").value;

    try {
      const resultado = await signInWithEmailAndPassword(auth, email, senha);

      if (!ehAdministrador(resultado.user)) {
        await signOut(auth);
        alert("Acesso exclusivo do administrador.");
        return;
      }

      alert("Login realizado com sucesso!");
    } catch (erro) {
      alert("Não foi possível entrar: " + erro.message);
    }
  });
}

if (formulario) {
  formulario.addEventListener("submit", async event => {
    event.preventDefault();

    if (!ehAdministrador(auth.currentUser)) {
      alert("Você não tem permissão para cadastrar conteúdos.");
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
      alert("Conteúdo cadastrado!");
    } catch (erro) {
      alert("Erro ao cadastrar: " + erro.message);
    }
  });
}

async function carregarConteudos() {
  if (!lista) return;

  try {
    const consulta = query(conteudosRef, orderBy("criadoEm", "desc"));
    const resultado = await getDocs(consulta);

    lista.innerHTML = "";

    resultado.forEach(item => {
      const dados = item.data();

      const elemento = document.createElement("article");
      const titulo = document.createElement("h3");
      const descricao = document.createElement("p");
      const categoria = document.createElement("small");
      const botaoExcluir = document.createElement("button");

      titulo.textContent = dados.titulo || "";
      descricao.textContent = dados.descricao || "";
      categoria.textContent = dados.categoria || "";
      botaoExcluir.textContent = "Excluir";

      botaoExcluir.addEventListener("click", async () => {
        if (!ehAdministrador(auth.currentUser)) return;

        if (confirm("Deseja excluir este conteúdo?")) {
          await deleteDoc(doc(db, "conteudos", item.id));
          carregarConteudos();
        }
      });

      elemento.append(categoria, titulo, descricao, botaoExcluir);
      lista.appendChild(elemento);
    });
  } catch (erro) {
    console.error("Erro ao carregar conteúdos:", erro);
  }
}

window.sairAdmin = () => signOut(auth);

