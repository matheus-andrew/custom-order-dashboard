"use client";

type MoneyInputProps = {
  defaultValue?: number | string | null;
  id: string;
  name: string;
  placeholder?: string;
  required?: boolean;
};

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

function formatRupiahInput(value: string) {
  const digits = digitsOnly(value);

  if (!digits) {
    return "";
  }

  return `Rp ${Number(digits).toLocaleString("id-ID")}`;
}

export function MoneyInput({
  defaultValue,
  id,
  name,
  placeholder = "Rp 0",
  required = false,
}: MoneyInputProps) {
  const initialDigits =
    defaultValue === null || defaultValue === undefined
      ? ""
      : digitsOnly(String(defaultValue));

  return (
    <input
      className="input"
      defaultValue={formatRupiahInput(initialDigits)}
      id={id}
      inputMode="numeric"
      name={name}
      onInput={(event) => {
        const input = event.currentTarget;

        input.value = formatRupiahInput(input.value);
      }}
      placeholder={placeholder}
      required={required}
      type="text"
    />
  );
}
