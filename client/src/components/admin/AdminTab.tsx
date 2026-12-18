import { useEffect, useState } from "react";
import { Metrics } from "./Metrics";
import { Users } from "./Users";
import styles from "./admin.module.css";
import { bindStyles } from "../../ui";

const cx = bindStyles(styles);

export default function AdminTab({ active, user }: any) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (active) setSeen(true);
  }, [active]);
  if (!seen) return null; // só carrega quando a aba é aberta
  return (
    <>
      <p className={cx("sub tab-sub")}>Painel de administração: uso dos heróis na plataforma e controle das contas.</p>
      <main className={cx("adm")}>
        <Metrics />
        <Users me={user} />
      </main>
    </>
  );
}
