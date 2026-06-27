import { exercises } from "./src/data/exercises";
console.log(JSON.stringify(exercises.map(e => ({ id: e.id, number: e.number, title: e.title })), null, 2));
