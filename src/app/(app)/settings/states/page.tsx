import { redirect } from "next/navigation";

export default function StatesRedirectPage() {
  redirect("/settings/members");
}
