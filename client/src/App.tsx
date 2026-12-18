import { useEffect, useState } from "react";
import Login from "./components/history/Login";
import {
  ConfirmEmail,
  RecoverPassword,
  ResetPassword,
  confirmEmailTokenFromUrl,
  resetTokenFromUrl,
  setPasswordMin,
} from "./components/history/Password";
import { accountCx } from "./components/history/styles";
import { Spinner } from "./ui";
import { SharedBuildPage, sharedBuildFromUrl } from "./components/share/ShareBuild";
import { authApi } from "./api";
import { MainApp } from "./MainApp";

/** Login local: sem conta logada, mostra a tela de entrada antes do app. */
export default function App() {
  const [auth, setAuth] = useState<any>(null); // { user, hasUsers }
  useEffect(() => {
    authApi
      .me()
      .then((r) => {
        setPasswordMin(r.passwordMin);
        setAuth(r);
      })
      .catch(() => setAuth({ user: null, hasUsers: true, offline: true }));
  }, []);
  const [resetToken, setResetToken] = useState(resetTokenFromUrl);
  const [recover, setRecover] = useState<string | null>(null); // nome digitado ao abrir "Esqueci minha senha"
  const [confirmToken, setConfirmToken] = useState(confirmEmailTokenFromUrl);
  const [sharedBuild, setSharedBuild] = useState(sharedBuildFromUrl);
  // Build compartilhada (/?build=): abre sem login, antes de qualquer outra tela.
  if (sharedBuild) return <SharedBuildPage id={sharedBuild} onClose={() => setSharedBuild("")} />;
  if (confirmToken) return <ConfirmEmail token={confirmToken} onDone={() => setConfirmToken("")} />;
  if (resetToken) {
    return (
      <ResetPassword
        token={resetToken}
        onDone={(user) => {
          setResetToken("");
          setAuth({ user, hasUsers: true });
        }}
        onCancel={() => setResetToken("")}
      />
    );
  }
  if (!auth)
    return (
      <div className={accountCx("app login-wait")}>
        <Spinner />
      </div>
    );
  if (!auth.user && !auth.offline && recover != null) {
    return (
      <RecoverPassword
        initialName={recover}
        mailEnabled={!!auth.mailEnabled}
        onToken={(token) => {
          setRecover(null);
          setResetToken(token);
        }}
        onCancel={() => setRecover(null)}
      />
    );
  }
  if (!auth.user && !auth.offline) {
    return (
      <Login
        hasUsers={auth.hasUsers}
        onDone={(user) => setAuth({ user, hasUsers: true })}
        onForgot={(name: string) => setRecover(name || "")}
      />
    );
  }
  return (
    <MainApp
      user={auth.user}
      onLogout={async () => {
        await authApi.logout().catch(() => {});
        setAuth({ ...auth, user: null, hasUsers: true });
      }}
    />
  );
}
