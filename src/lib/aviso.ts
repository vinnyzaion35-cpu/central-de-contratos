/** Erro com mensagem que pode ser mostrada na tela. */
export class Aviso extends Error {
  constructor(public status: number, mensagem: string) { super(mensagem); }
}
