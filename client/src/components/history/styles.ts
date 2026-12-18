// Classes das telas de conta (login-, pw-) e do histórico (h-), num só cx para a pasta.
import { bindStyles } from "../../ui";
import account from "./account.module.css";
import history from "./history.module.css";

export const cx = bindStyles({ ...account, ...history });
/** Só as classes da conta: usado fora da pasta (App, build compartilhada). */
export const accountCx = bindStyles(account);
