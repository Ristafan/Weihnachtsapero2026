import { Brand, Screen } from "../ui/Screen";
import { PrivacyNotice } from "./PrivacyNotice";

/** `/datenschutz`: the privacy notice on its own page, linked from the app. */
export function PrivacyPage() {
  return (
    <Screen>
      <Brand />
      <PrivacyNotice />
    </Screen>
  );
}
