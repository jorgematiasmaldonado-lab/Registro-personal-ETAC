// ============================================================
//  CONFIGURACIÓN · completar con los datos del proyecto Firebase
//  (Consola Firebase > Configuración del proyecto > Tus apps > Web)
//  Mientras apiKey esté vacío, la app funciona en MODO DEMO
//  (datos de prueba guardados sólo en el navegador).
// ============================================================
export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

// Texto que se mezcla con el DNI para generar el ID interno de cada efectivo.
// Definirlo UNA vez antes de cargar el padrón y no cambiarlo después.
export const SALT = "etac-registro-2026";

export const DEMO = !firebaseConfig.apiKey;
export const APP_NOMBRE = "Registro de Personal en Operativos";
