"use client";

import { useState } from "react";
import { Coins, Plus, Save } from "lucide-react";
import type { StakingLimits, StakingTier } from "./admin-data";
import { CardHeading, Field, Panel, Switch } from "./admin-ui";

function pluralizeDuration(value: number, unit: string) {
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

export function formatStakingDuration(seconds: number) {
  if (seconds >= 86_400 && seconds % 86_400 === 0) {
    return pluralizeDuration(seconds / 86_400, "day");
  }
  if (seconds >= 3_600 && seconds % 3_600 === 0) {
    return pluralizeDuration(seconds / 3_600, "hour");
  }
  if (seconds >= 60 && seconds % 60 === 0) {
    return pluralizeDuration(seconds / 60, "minute");
  }
  if (seconds >= 86_400) return `${(seconds / 86_400).toFixed(1)} days`;
  if (seconds >= 3_600) return `${(seconds / 3_600).toFixed(1)} hours`;
  return pluralizeDuration(Math.round(seconds), "second");
}

function durationFromInputs(days: string, minutes: string) {
  const dayCount = Number(days);
  const minuteCount = Number(minutes);
  return Number.isFinite(dayCount) && Number.isFinite(minuteCount)
    ? Math.round(86_400 * dayCount + 60 * minuteCount)
    : Number.NaN;
}

function durationError(duration: number, limits: StakingLimits) {
  return !Number.isInteger(duration) ||
    duration < limits.minDuration ||
    duration > limits.maxDuration
    ? `Use ${formatStakingDuration(limits.minDuration)} to ${formatStakingDuration(limits.maxDuration)}.`
    : null;
}

function DurationInputs({
  days,
  minutes,
  disabled,
  onDays,
  onMinutes,
  placeholder,
}: {
  days: string;
  minutes: string;
  disabled: boolean;
  onDays: (value: string) => void;
  onMinutes: (value: string) => void;
  placeholder?: { days: string; minutes: string };
}) {
  return (
    <>
      <Field label="Lock (days)">
        <input
          className="input"
          inputMode="decimal"
          placeholder={placeholder?.days}
          value={days}
          disabled={disabled}
          onChange={(event) => onDays(event.target.value)}
        />
      </Field>
      <Field label="+ minutes">
        <input
          className="input"
          inputMode="decimal"
          placeholder={placeholder?.minutes}
          value={minutes}
          disabled={disabled}
          onChange={(event) => onMinutes(event.target.value)}
        />
      </Field>
    </>
  );
}

function StakingPeriodRow({
  tier,
  limits,
  disabled,
  onSave,
}: {
  tier: StakingTier;
  limits: StakingLimits;
  disabled: boolean;
  onSave: (
    tier: StakingTier,
    duration: number,
    active: boolean,
  ) => Promise<void>;
}) {
  const [days, setDays] = useState(
    String(Math.floor(tier.duration / 86_400)),
  );
  const [minutes, setMinutes] = useState(
    String((tier.duration % 86_400) / 60),
  );
  const duration = durationFromInputs(days, minutes);
  const error = durationError(duration, limits);
  const dirty = duration !== tier.duration;

  return (
    <div
      className={
        tier.active
          ? "rounded-2xl border border-paper/10 bg-ink/40 p-4"
          : "rounded-2xl border border-paper/[0.06] bg-ink/20 p-4 opacity-80"
      }
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold text-paper">
          Period {tier.id + 1}
          <span className="ml-2 font-mono text-[10px] font-normal text-paper-mute">
            {formatStakingDuration(tier.duration)}
          </span>
        </p>
        <label className="flex items-center gap-2 text-[10px] text-paper-mute">
          {tier.active ? "Open" : "Closed"}
          <Switch
            checked={tier.active}
            onCheckedChange={(active) =>
              void onSave(tier, tier.duration, active)
            }
            disabled={disabled}
            label={`Period ${tier.id + 1} open for new stakes`}
          />
        </label>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <DurationInputs
          days={days}
          minutes={minutes}
          disabled={disabled}
          onDays={setDays}
          onMinutes={setMinutes}
        />
        <button
          type="button"
          disabled={disabled || !dirty || error !== null}
          onClick={() => void onSave(tier, duration, tier.active)}
          className="btn-ghost h-12 px-5 text-xs"
        >
          <Save className="size-3.5" />
          Save
        </button>
      </div>

      {dirty && error ? (
        <p role="alert" className="mt-2 text-[10px] text-danger">
          {error}
        </p>
      ) : Number.isFinite(duration) && duration > 0 ? (
        <p className="mt-2 text-[10px] text-paper-mute">
          Locks for {formatStakingDuration(duration)}
        </p>
      ) : null}
    </div>
  );
}

function AddStakingPeriod({
  limits,
  full,
  disabled,
  onAdd,
}: {
  limits: StakingLimits;
  full: boolean;
  disabled: boolean;
  onAdd: (duration: number) => Promise<void>;
}) {
  const [days, setDays] = useState("");
  const [minutes, setMinutes] = useState("");
  const duration = durationFromInputs(days, minutes);
  const error =
    days.trim() || minutes.trim() ? durationError(duration, limits) : "empty";

  return (
    <div className="mt-5 border-t border-paper/[0.07] pt-4">
      <p className="text-xs font-semibold text-paper">Add a period</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <DurationInputs
          days={days}
          minutes={minutes}
          disabled={disabled || full}
          onDays={setDays}
          onMinutes={setMinutes}
          placeholder={{ days: "7", minutes: "0" }}
        />
        <button
          type="button"
          disabled={disabled || full || error !== null}
          onClick={async () => {
            await onAdd(duration);
            setDays("");
            setMinutes("");
          }}
          className="btn-ghost h-12 px-5 text-xs"
        >
          <Plus className="size-3.5" />
          Add
        </button>
      </div>

      {full ? (
        <p className="mt-2 text-[10px] text-paper-mute">
          The contract allows at most {limits.maxTiers} periods. Close one you no
          longer need and edit it instead.
        </p>
      ) : error && error !== "empty" ? (
        <p role="alert" className="mt-2 text-[10px] text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function StakingPeriodsPanel({
  tiers,
  limits,
  loaded,
  disabled,
  onSave,
  onAdd,
}: {
  tiers: StakingTier[];
  limits: StakingLimits;
  loaded: boolean;
  disabled: boolean;
  onSave: (
    tier: StakingTier,
    duration: number,
    active: boolean,
  ) => Promise<void>;
  onAdd: (duration: number) => Promise<void>;
}) {
  return (
    <Panel>
      <CardHeading
        icon={Coins}
        title="Staking periods"
        description="Each period locks an NFT for a set time. Edits apply to new stakes only; every existing stake keeps the unlock time it was created with."
      />

      <div className="mt-4 space-y-3">
        {tiers.map((tier) => (
          <StakingPeriodRow
            key={`${tier.id}:${tier.duration}:${tier.active}`}
            tier={tier}
            limits={limits}
            disabled={disabled}
            onSave={onSave}
          />
        ))}
        {tiers.length === 0 && loaded ? (
          <p className="rounded-2xl border border-paper/10 px-4 py-6 text-center text-[11px] text-paper-mute">
            No periods yet. Add one below.
          </p>
        ) : null}
      </div>

      <AddStakingPeriod
        limits={limits}
        full={tiers.length >= limits.maxTiers}
        disabled={disabled}
        onAdd={onAdd}
      />
    </Panel>
  );
}
