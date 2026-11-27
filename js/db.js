// Elige la capa de datos: Firebase real o modo demo (localStorage)
import { DEMO } from './config.js';
const db = DEMO ? await import('./db.demo.js') : await import('./db.firebase.js');
export default db;
