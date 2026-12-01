// ============================================================
//  CONFIGURACIÓN · completar con los datos del proyecto Firebase
//  (Consola Firebase > Configuración del proyecto > Tus apps > Web)
//  Mientras apiKey esté vacío, la app funciona en MODO DEMO
//  (datos de prueba guardados sólo en el navegador).
// ============================================================
export const firebaseConfig = {
  apiKey: "AIzaSyB3OBS42CBCWlDMrKk5AVxiBhtf9Kh53Ac",
  authDomain: "etac-operativos.firebaseapp.com",
  projectId: "etac-operativos",
  storageBucket: "etac-operativos.firebasestorage.app",
  messagingSenderId: "612280287012",
  appId: "1:612280287012:web:04cceafb5df8372afcfdb1"
};

// Texto que se mezcla con el DNI para generar el ID interno de cada efectivo.
// Definirlo UNA vez antes de cargar el padrón y no cambiarlo después.
export const SALT = "etac-registro-2026";

export const DEMO = !firebaseConfig.apiKey;
export const APP_NOMBRE = "Registro de Personal en Operativos";
