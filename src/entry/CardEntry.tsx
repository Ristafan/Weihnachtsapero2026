import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { api } from "../../convex/_generated/api";
import { reasonText } from "../lib/format";
import { getSessionToken, setSessionToken } from "../lib/session";
import { Button } from "../ui/Button";
import { Screen, Title } from "../ui/Screen";
import { Confirmation } from "./Confirmation";
import { Register, type Registered } from "./Register";

/** `/k/:token` — FR-3 / FR-4: register, restore, rejoin or foreign card. */
export function CardEntry() {
  const { token = "" } = useParams();
  const [sessionToken] = useState(getSessionToken);
  const [registered, setRegistered] = useState<Registered | null>(null);
  const status = useQuery(api.cards.status, { cardToken: token, sessionToken });

  // After registering, the status query flips to "claimed"; keep the confirmation.
  if (registered) {
    return (
      <Screen>
        <Confirmation registered={registered} />
      </Screen>
    );
  }

  if (status === undefined) {
    return (
      <Screen>
        <p className="text-xl">Karte wird geladen …</p>
      </Screen>
    );
  }

  switch (status.kind) {
    case "unknown":
      return <Message title="Diese Karte kennen wir nicht." />;
    case "closed":
      return <Message title="Das Spiel ist vorbei." text="Danke fürs Mitspielen!" />;
    case "unclaimed":
      return (
        <Screen>
          <Register cardToken={token} onDone={setRegistered} />
        </Screen>
      );
    case "claimed_other":
      return <Message title={`Diese Karte gehört ${status.name}.`} showBack />;
    case "claimed_self_or_none":
      if (status.loggedIn && !status.gone) return <Navigate to="/" replace />;
      return <Restore cardToken={token} sessionToken={sessionToken} name={status.name} gone={status.gone} />;
  }
}

function Restore(props: { cardToken: string; sessionToken?: string; name: string; gone: boolean }) {
  const restore = useMutation(api.cards.restore);
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      const result = await restore({ cardToken: props.cardToken, sessionToken: props.sessionToken });
      if (!result.ok) return setError(reasonText(result.reason));
      setSessionToken(result.sessionToken);
      navigate("/", { replace: true });
    } catch {
      setError(reasonText("unknown"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen>
      <Title>{props.gone ? `Wieder dabei, ${props.name}?` : `Bist du ${props.name}?`}</Title>
      {error && <p role="alert" className="text-lg">{error}</p>}
      <Button onClick={confirm} pending={pending}>
        {props.gone ? "Ja, ich spiele wieder mit" : `Ja, ich bin ${props.name}`}
      </Button>
      <Button variant="ghost" onClick={() => navigate("/", { replace: true })}>
        Nein
      </Button>
    </Screen>
  );
}

function Message({ title, text, showBack = false }: { title: string; text?: string; showBack?: boolean }) {
  const navigate = useNavigate();
  return (
    <Screen>
      <Title>{title}</Title>
      {text && <p className="text-xl">{text}</p>}
      {showBack && (
        <Button variant="secondary" onClick={() => navigate("/", { replace: true })}>
          Zurück zum Spiel
        </Button>
      )}
    </Screen>
  );
}
