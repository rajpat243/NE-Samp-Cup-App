import { redirect } from "next/navigation";

// Until auth lands, the root goes straight to the home dashboard.
export default function Root() {
  redirect("/home");
}
