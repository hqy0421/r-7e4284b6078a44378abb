import { readJsonData } from '../layout/markup.mjs';

const reference = readJsonData('proof-reference');
const button = document.querySelector('#print');

button.addEventListener('click', () => {
  document.title = `Resource Priority Press · ${reference.id}`;
  window.print();
});
