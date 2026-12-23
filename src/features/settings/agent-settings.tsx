import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cloud, KeyRound, Laptop, Search } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { api, type AiModel, type AiSettings } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionList } from "@/components/ui/option-list";
import { Popover } from "@/components/ui/popover";
import { Segmented } from "@/components/ui/segmented";
import { serverQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";

const places = [
  { value: "local", label: "Local", icon: Laptop },
  { value: "cloud", label: "Cloud", icon: Cloud },
] as const;
const kinds = [
  { value: "anthropic", label: "Anthropic" },
  { value: "openAi", label: "OpenAI-compatible" },
] as const;
const addresses = { anthropic: "https://api.anthropic.com/v1", openAi: "https://api.openai.com/v1" };

/** Which model the agent uses, where it runs, and how long it may work. */
export function AgentSettings() {
  const { settings, changeSettings } = useShell();
  const { ai } = settings;
  const { place } = ai;
  const model = ai[place];
  const change = (patch: Partial<AiSettings>) => changeSettings({ ai: { ...ai, ...patch } });
  const edit = (patch: Partial<AiModel>) => change({ [place]: { ...model, ...patch } });
  const { data: server } = useQuery(serverQuery(place, model));

  return (
    <div className="grid gap-3">
      <p className="max-w-150 text-muted-foreground">
        The agent reads what you let it see and suggests changes. Nothing changes until you approve it, and it can never delete anything.
      </p>
      <Line label="Runs">
        <Segmented label="Where the agent runs" value={place} onValueChange={(next) => change({ place: next })} options={places} />
      </Line>
      <p role="status" className="max-w-150 text-muted-foreground sm:pl-30.5">
        {place === "local"
          ? "A model on this computer, such as one in Ollama. Nothing leaves this computer."
          : `Your requests and everything the agent reads are sent to ${server?.host || "this server"}. The app never changes to a cloud model by itself.`}
      </p>
      {/* Each place has its own fields, so what is half typed in one never ends up in the other. */}
      <div key={place} className="grid gap-3">
        {place === "cloud" && (
          <Line label="Works like">
            <Segmented
              label="Works like"
              value={model.api}
              onValueChange={(next) => edit({ api: next, model: "", ...(Object.values(addresses).includes(model.url) && { url: addresses[next] }) })}
              options={kinds}
            />
          </Line>
        )}
        <Text key={model.url} label="Address" value={model.url} problem={server?.problem} onSave={(url) => edit({ url })} />
        {(place === "cloud" || server?.hasKey) && !server?.problem && <Key model={model} hasKey={server?.hasKey ?? false} />}
        <ModelName model={model} place={place} onSave={(name) => edit({ model: name })} />
      </div>
      <Limit label="Step limit" unit="steps for one request" value={ai.maxSteps} most={200} onSave={(maxSteps) => change({ maxSteps })} />
      <Limit label="Time limit" unit="minutes for one request" value={ai.maxMinutes} most={120} onSave={(maxMinutes) => change({ maxMinutes })} />
    </div>
  );
}

function Line({ label, id, children }: { label: string; /** Of the field that it names. */ id?: string; children: ReactNode }) {
  const Name = id ? "label" : "span";
  return (
    <div className="flex min-h-8.5 flex-wrap items-center gap-2.5">
      <Name {...(id && { htmlFor: id })} className="w-28 shrink-0 text-muted-foreground">
        {label}
      </Name>
      {children}
    </div>
  );
}

type TextProps = { label: string; value: string; problem?: string | null | undefined; placeholder?: string; onSave: (value: string) => void; children?: ReactNode };

/** Saved when I leave the field or press Enter. */
function Text({ label, value, problem, placeholder, onSave, children }: TextProps) {
  const id = useId();
  const [text, setText] = useState(value);
  const save = () => {
    if (text.trim() !== value) onSave(text.trim());
  };
  return (
    <div className="grid gap-1.5">
      <Line label={label} id={id}>
        <Input
          id={id}
          value={text}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={(event) => setText(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => event.key === "Enter" && save()}
          className="max-w-100 min-w-40 flex-1"
        />
        {children}
      </Line>
      {problem && (
        <p id={`${id}-problem`} role="alert" className="text-meta text-destructive sm:pl-30.5">
          {problem}
        </p>
      )}
    </div>
  );
}

/** The key goes in and never comes back out. Windows keeps it, not my data. */
function Key({ model, hasKey }: { model: AiModel; hasKey: boolean }) {
  const id = useId();
  const client = useQueryClient();
  const [key, setKey] = useState("");
  const save = useMutation({
    mutationFn: (to: string) => api.ai.saveKey(model, to),
    onSuccess: () => {
      setKey("");
      void client.invalidateQueries({ queryKey: ["server"] });
    },
  });
  return (
    <form
      className="grid gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (key.trim()) save.mutate(key.trim());
      }}
    >
      <Line label="Key" id={id}>
        {hasKey ? (
          <>
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <KeyRound aria-hidden className="size-4 stroke-[1.75]" /> A key is saved
            </span>
            <Button disabled={save.isPending} onClick={() => save.mutate("")}>
              Remove the key
            </Button>
          </>
        ) : (
          <>
            <Input id={id} type="password" value={key} autoComplete="off" spellCheck={false} onChange={(event) => setKey(event.target.value)} className="max-w-100 min-w-40 flex-1" />
            <Button type="submit" disabled={key.trim() === "" || save.isPending}>
              Save key
            </Button>
          </>
        )}
      </Line>
      {save.error && (
        <p role="alert" className="text-meta text-destructive sm:pl-30.5">
          {save.error.message}
        </p>
      )}
      <p className="max-w-150 text-meta text-muted-foreground sm:pl-30.5">Kept in the Windows Credential Manager. It is never in your data, backups or exports.</p>
    </form>
  );
}

/** Free text, because every server names its models in its own way. It can also be asked for them. */
function ModelName({ model, place, onSave }: { model: AiModel; place: AiSettings["place"]; onSave: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const find = useMutation({ mutationFn: () => api.ai.models(place, model), onSuccess: () => setOpen(true) });
  return (
    <Text
      key={model.model}
      label="Model"
      value={model.model}
      placeholder={place === "local" ? "Such as qwen3:8b" : "The name your provider gives it"}
      problem={find.error?.message}
      onSave={onSave}
    >
      <Popover
        label="Models"
        align="end"
        open={open}
        onOpenChange={(next) => (next ? find.mutate() : setOpen(false))}
        trigger={
          <Button disabled={find.isPending}>
            <Search /> {find.isPending ? "Asking the server" : "Find models"}
          </Button>
        }
      >
        <OptionList
          label="Models"
          placeholder="Find a model"
          emptyText="The server has no models yet."
          options={(find.data ?? []).map((name) => ({ value: name, label: name }))}
          selected={[model.model]}
          onSelect={(name) => {
            setOpen(false);
            onSave(name);
          }}
        />
      </Popover>
    </Text>
  );
}

function Limit({ label, unit, value, most, onSave }: { label: string; unit: string; value: number; most: number; onSave: (value: number) => void }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const save = () => {
    const next = Math.min(most, Math.max(1, Math.round(Number(text)) || value));
    setText(String(next));
    if (next !== value) onSave(next);
  };
  return (
    <Line label={label} id={id}>
      <Input
        id={id}
        inputMode="numeric"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => event.key === "Enter" && save()}
        className="w-18 tabular-nums"
      />
      <span className="text-muted-foreground">{unit}</span>
    </Line>
  );
}
