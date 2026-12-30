"use client";

import { useEffect, useState } from "react";
import { Seg, Select } from "@/components/ui";
import { EFFORT_LABEL, EFFORTS_BY_PROVIDER, type Effort } from "@/lib/ai/options";
import { effortOf, updateAiPrefs, useAiPrefs, type Provider } from "@/lib/client/aiPrefs";

type Models = Record<Provider, { id: string; label: string }[]>;
const NAME: Record<Provider, string> = { codex: "ChatGPT", grok: "Grok" };

/** Settings → default provider, model and reasoning effort, and ChatGPT Fast mode. */
export function AssistantDefaults({ connected }: { connected: Record<Provider, boolean> | null }) {
  const prefs = useAiPrefs();
  const [models, setModels] = useState<Models | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/ai/models")
      .then((r) => r.json() as Promise<Models>)
      .then((m) => !cancelled && setModels(m))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const providers: Provider[] = ["codex", "grok"];
  const defaultProvider = prefs.provider ?? (connected?.grok && !connected.codex ? "grok" : "codex");

  return (
    <>
      <div className="card">
        <div className="setting-row">
          <div>
            <h3 className="name">Default assistant</h3>
            <p className="cap">Which subscription answers when both are connected.</p>
          </div>
          <Seg label="Default assistant" value={NAME[defaultProvider]} options={["ChatGPT", "Grok"] as const} onChange={(v) => updateAiPrefs((p) => ({ ...p, provider: v === "Grok" ? "grok" : "codex" }))} />
        </div>
      </div>
      {providers.map((p) => (
        <div key={p} className="card">
          <div className="card-head">
            <h3 className="card-title">{NAME[p]}</h3>
            {connected && !connected[p] && <span className="cap">Not connected</span>}
          </div>
          <div className="setting-row">
            <div className="name">Model</div>
            <Select aria-label={`${NAME[p]} model`} value={prefs.model[p] ?? ""} onChange={(e) => updateAiPrefs((x) => ({ ...x, model: { ...x.model, [p]: e.target.value || undefined } }))}>
              <option value="">{NAME[p]} default</option>
              {models?.[p]?.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </Select>
          </div>
          <div className="setting-row">
            <div>
              <div className="name">Reasoning effort</div>
              <p className="cap">Higher effort is slower and more thorough.</p>
            </div>
            <Seg
              label={`${NAME[p]} reasoning effort`}
              value={EFFORT_LABEL[effortOf(prefs, p)]}
              options={EFFORTS_BY_PROVIDER[p].map((e) => EFFORT_LABEL[e])}
              onChange={(label) => {
                const effort = (Object.keys(EFFORT_LABEL) as Effort[]).find((e) => EFFORT_LABEL[e] === label);
                if (effort) updateAiPrefs((x) => ({ ...x, effort: { ...x.effort, [p]: effort } }));
              }}
            />
          </div>
          {p === "codex" && (
            <div className="setting-row">
              <div>
                <div className="name">Fast mode</div>
                <p className="cap">Priority processing, which uses your plan&apos;s credits faster. If your plan doesn&apos;t include it, answers run at standard speed and the assistant tells you.</p>
              </div>
              <button type="button" role="switch" aria-checked={prefs.fast} aria-label="ChatGPT Fast mode" className="switch" onClick={() => updateAiPrefs((x) => ({ ...x, fast: !x.fast }))} />
            </div>
          )}
        </div>
      ))}
    </>
  );
}
