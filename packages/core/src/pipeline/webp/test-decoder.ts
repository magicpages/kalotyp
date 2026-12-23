/**
 * Test-only reader for the WebP lossless subset the alpha encoder writes,
 * written from the decoder pseudocode in RFC 9649 §3. Production code never
 * imports it. It reads every prefix-code form the format allows, so a test
 * fails if the encoder emits anything a real decoder would reject.
 */
export class BitReader {
  private bitPosition = 0;

  constructor(private readonly bytes: Uint8Array) {}

  read(bits: number): number {
    let value = 0;
    for (let i = 0; i < bits; i += 1) {
      const byte = this.bytes[this.bitPosition >> 3];
      if (byte === undefined) throw new Error('read past the end of the stream');
      value |= ((byte >> (this.bitPosition & 7)) & 1) << i;
      this.bitPosition += 1;
    }
    return value;
  }

  /** Bits consumed so far. */
  get position(): number {
    return this.bitPosition;
  }
}

export interface DecodedCode {
  readonly lengths: Uint8Array;
  readSymbol(reader: BitReader): number;
}

/** Build a decoder from code lengths, the canonical way (§3.7.1). */
export function codeFromLengths(lengths: Uint8Array): DecodedCode {
  const used: number[] = [];
  lengths.forEach((length, symbol) => {
    if (length > 0) used.push(symbol);
  });
  if (used.length === 0) throw new Error('prefix code with no symbols');
  const only = used[0] ?? 0;
  if (used.length === 1) return { lengths, readSymbol: () => only };

  let kraft = 0;
  for (const symbol of used) kraft += 2 ** -(lengths[symbol] ?? 0);
  if (kraft !== 1) throw new Error(`prefix code is not complete (Kraft sum ${kraft})`);

  const table = new Map<string, number>();
  let code = 0;
  let previousLength = 0;
  const bySymbolWithinLength = [...used].sort(
    (a, b) => (lengths[a] ?? 0) - (lengths[b] ?? 0) || a - b,
  );
  for (const symbol of bySymbolWithinLength) {
    const length = lengths[symbol] ?? 0;
    code <<= length - previousLength;
    previousLength = length;
    table.set(`${length}:${code}`, symbol);
    code += 1;
  }
  return {
    lengths,
    readSymbol(reader) {
      let value = 0;
      for (let length = 1; length <= 15; length += 1) {
        value = (value << 1) | reader.read(1);
        const symbol = table.get(`${length}:${value}`);
        if (symbol !== undefined) return symbol;
      }
      throw new Error('invalid prefix code');
    },
  };
}

const CODE_LENGTH_ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

/** Read a simple or normal prefix code for an alphabet of `alphabetSize` (§3.7.2.1). */
export function readPrefixCode(reader: BitReader, alphabetSize: number): DecodedCode {
  const lengths = new Uint8Array(alphabetSize);
  if (reader.read(1) === 1) {
    const symbolCount = reader.read(1) + 1;
    const firstBits = reader.read(1) === 1 ? 8 : 1;
    lengths[reader.read(firstBits)] = 1;
    if (symbolCount === 2) lengths[reader.read(8)] = 1;
    return codeFromLengths(lengths);
  }

  const codeLengthLengths = new Uint8Array(19);
  const count = 4 + reader.read(4);
  for (let i = 0; i < count; i += 1) codeLengthLengths[CODE_LENGTH_ORDER[i] ?? 0] = reader.read(3);
  const lengthCode = codeFromLengths(codeLengthLengths);
  let maxSymbol = alphabetSize;
  if (reader.read(1) === 1) {
    const lengthBits = 2 + 2 * reader.read(3);
    maxSymbol = 2 + reader.read(lengthBits);
  }
  let symbol = 0;
  let previous = 8;
  while (symbol < alphabetSize) {
    if (maxSymbol === 0) break;
    maxSymbol -= 1;
    const token = lengthCode.readSymbol(reader);
    if (token < 16) {
      lengths[symbol] = token;
      symbol += 1;
      if (token !== 0) previous = token;
      continue;
    }
    const repeat =
      token === 16 ? 3 + reader.read(2) : token === 17 ? 3 + reader.read(3) : 11 + reader.read(7);
    const value = token === 16 ? previous : 0;
    for (let i = 0; i < repeat; i += 1) {
      if (symbol >= alphabetSize) throw new Error('code length run past the alphabet');
      lengths[symbol] = value;
      symbol += 1;
    }
  }
  return codeFromLengths(lengths);
}

/** Decode an LZ77 length or distance from its prefix symbol (§3.6.2.2). */
export function readPrefixedValue(reader: BitReader, prefix: number): number {
  if (prefix < 4) return prefix + 1;
  const extraBits = (prefix - 2) >> 1;
  const offset = (2 + (prefix & 1)) << extraBits;
  return offset + reader.read(extraBits) + 1;
}

/**
 * Decode an `ALPH` lossless payload (header byte excluded) back into the
 * alpha plane. Supports one prefix code group, no transforms, no color cache,
 * and the neighbour distance codes up to 4.
 */
export function decodeAlphaLossless(stream: Uint8Array, width: number, height: number): Uint8Array {
  const reader = new BitReader(stream);
  if (reader.read(1) !== 0) throw new Error('transforms are not supported');
  if (reader.read(1) !== 0) throw new Error('color cache is not supported');
  if (reader.read(1) !== 0) throw new Error('meta prefix codes are not supported');
  const green = readPrefixCode(reader, 256 + 24);
  const red = readPrefixCode(reader, 256);
  const blue = readPrefixCode(reader, 256);
  const alpha = readPrefixCode(reader, 256);
  const distance = readPrefixCode(reader, 40);

  const NEIGHBOURS: ReadonlyArray<readonly [number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [-1, 1],
  ];
  const out = new Uint8Array(width * height);
  let position = 0;
  while (position < out.length) {
    const symbol = green.readSymbol(reader);
    if (symbol < 256) {
      red.readSymbol(reader);
      blue.readSymbol(reader);
      alpha.readSymbol(reader);
      out[position] = symbol;
      position += 1;
      continue;
    }
    const length = readPrefixedValue(reader, symbol - 256);
    const code = readPrefixedValue(reader, distance.readSymbol(reader));
    const neighbour = NEIGHBOURS[code - 1];
    if (!neighbour) throw new Error(`distance code ${code} is not supported`);
    const [xi, yi] = neighbour;
    const dist = Math.max(1, xi + yi * width);
    if (dist > position) throw new Error('copy reaches before the first pixel');
    if (position + length > out.length) throw new Error('copy runs past the last pixel');
    for (let i = 0; i < length; i += 1) {
      out[position] = out[position - dist] ?? 0;
      position += 1;
    }
  }
  return out;
}
