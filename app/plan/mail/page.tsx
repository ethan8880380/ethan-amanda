import { redirect } from "next/navigation";

// Mail now lives on Invites (the "To send" stage).
export default function MailPage() {
  redirect("/plan/invites?stage=send");
}
