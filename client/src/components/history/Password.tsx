// Senha e e-mail: tela do link de redefinição (?reset=TOKEN), "Esqueci minha senha" (por e-mail ou pelas
// perguntas sobre o gear da conta), confirmação de e-mail (?confirm-email=TOKEN) e as janelas "Trocar senha"
// e "E-mail" para quem está logado.


// Cada parte fica no seu arquivo; este reúne as exportações usadas pelo App.
export { PASSWORD_MIN, setPasswordMin, resetTokenFromUrl, clearResetFromUrl, confirmEmailTokenFromUrl } from "./passwordShared";
export { ResetPassword } from "./ResetPassword";
export { ChangePasswordModal } from "./ChangePasswordModal";
export { RecoverPassword } from "./RecoverPassword";
export { ConfirmEmail, EmailModal } from "./EmailModals";
