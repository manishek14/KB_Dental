/**
 * Owner round §5 — National ID validation test matrix.
 *
 * Runnable evidence (no test framework needed — mirrors the repo's
 * verify-holidays.ts convention):
 *   bun scripts/verify-national-id.ts
 *
 * Cases mandated by the owner: valid, bad checksum, 9/11 digits, letters,
 * punctuation, FA/AR digits, leading zero, and the banned "p012345678"
 * strip-after-the-fact loophole.
 */
import {
  filterNationalIdInput,
  isValidIranianNationalId,
  normalizeDigits,
} from "../src/lib/validations/national-id";

let pass = 0;
let fail = 0;

function check(name: string, actual: unknown, expected: unknown) {
  if (actual === expected) {
    pass++;
    console.log(`PASS: ${name}`);
  } else {
    fail++;
    console.error(
      `FAIL: ${name} (expected=${String(expected)} actual=${String(actual)})`
    );
  }
}

// Valid IDs (real mod-11 checksums): 0000000019 / 0061234567 (seed) /
// 0000000043 (leading-zero family) / Persian-digit spelling of a valid id.
check("valid id 0000000019", isValidIranianNationalId("0000000019"), true);
check("valid id 0000000043 (leading zeros)", isValidIranianNationalId("0000000043"), true);
check("valid id 0061234567 (seed fixture)", isValidIranianNationalId("0061234567"), true);
check("valid id with FA digits ۰۰۶۱۲۳۴۵۶۷", isValidIranianNationalId("۰۰۶۱۲۳۴۵۶۷"), true);
check("valid id with AR digits", isValidIranianNationalId("٠٠٦١٢٣٤٥٦٧"), true);

// Shape failures
check("9 digits rejected", isValidIranianNationalId("007958832"), false);
check("11 digits rejected", isValidIranianNationalId("00795883200"), false);
check("empty rejected", isValidIranianNationalId(""), false);

// Checksum failures
check("bad checksum", isValidIranianNationalId("0079588321"), false);
check("all same digits (0000000000)", isValidIranianNationalId("0000000000"), false);
check("all same digits (1111111111)", isValidIranianNationalId("1111111111"), false);

// Owner §5 — letters/punctuation must REJECT, never be stripped away
check("p012345678 (banned loophole) rejected", isValidIranianNationalId("p012345678"), false);
check("p0123456789 (letter + 10 digits) rejected", isValidIranianNationalId("p0123456789"), false);
check("0123456789x rejected", isValidIranianNationalId("0123456789x"), false);
check("punctuation inside rejected", isValidIranianNationalId("00795-88320"), false);
check("space inside rejected", isValidIranianNationalId("0079 588320"), false);

// Typing filter
check("filter FA digits while typing", filterNationalIdInput("۰۰۶۱۲۳۴۵۶۷"), "0061234567");
check("filter strips letters", filterNationalIdInput("p012345678"), "012345678");
check("filter strips punctuation", filterNationalIdInput("00795-88320"), "0079588320");
check("filter caps at 10", filterNationalIdInput("123456789012345"), "1234567890");
check("normalizeDigits passthrough latin", normalizeDigits("0061234567"), "0061234567");

console.log(`\nNATIONAL-ID RESULT: PASS=${pass} FAIL=${fail}`);
process.exit(fail === 0 ? 0 : 1);
