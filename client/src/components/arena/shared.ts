import { bindStyles } from "../../ui";
import styles from "../gvg/gvg.module.css";

export const cx = bindStyles(styles);

export const SEL_KEY = "e7arena-sel";

export const pct = (v, d = 1) => (v == null ? "–" : `${(v * 100).toFixed(d).replace(".", ",")}%`);

export const fmtInt = (n) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));

export const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "–");

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
