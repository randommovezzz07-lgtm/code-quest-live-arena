import { REGEXP_ONLY_DIGITS_AND_CHARS } from "input-otp";

import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { normalizeCode } from "@/lib/game-rules";

export function CodeInput({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
}) {
  return (
    <InputOTP
      id={id}
      maxLength={6}
      value={value}
      onChange={(v) => onChange(normalizeCode(v))}
      pasteTransformer={normalizeCode}
      pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
      inputMode="text"
      autoCapitalize="characters"
      autoComplete="off"
      aria-invalid={invalid ?? false}
    >
      <InputOTPGroup className="gap-1.5 sm:gap-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <InputOTPSlot
            key={i}
            index={i}
            className="h-14 w-11 rounded-md border bg-paper font-display text-3xl font-black text-ink first:rounded-l-md first:border-l last:rounded-r-md data-[active=true]:ring-3 sm:h-16 sm:w-13"
          />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}
