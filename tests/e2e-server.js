import { start } from './harness.js';
const t = await start(4599);
console.log('pronto', t.base);
// Login de teste: o navegador pede o state real e o código aponta para um membro simulado.
for (const uid of ['100001', '100021', '100010']) t.discord.codes.set(`code-${uid}`, uid);
