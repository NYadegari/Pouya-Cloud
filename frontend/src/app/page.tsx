import { redirect } from "next/navigation";

/** Landing is the shop — login is optional until checkout. */
export default function RootPage() {
  redirect("/shop");
}
