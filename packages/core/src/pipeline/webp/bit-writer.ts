/**
 * Bit writer for the WebP lossless bitstream. Bits fill each byte from the
 * least significant end, the order a decoder's `ReadBits(n)` consumes them
 * (RFC 9649 §3.2).
 */
export class BitWriter {
  private buffer: Uint8Array;
  private byteLength = 0;
  private pending = 0;
  private pendingBits = 0;

  constructor(initialCapacity = 4096) {
    this.buffer = new Uint8Array(initialCapacity);
  }

  /** Append the low `bits` bits of `value`. `bits` must be at most 24. */
  write(value: number, bits: number): void {
    if (bits === 0) return;
    // `pendingBits` stays below 8 between calls, so the shifted value fits in
    // 31 bits and the bitwise operators never overflow.
    this.pending |= (value & ((1 << bits) - 1)) << this.pendingBits;
    this.pendingBits += bits;
    while (this.pendingBits >= 8) {
      this.pushByte(this.pending & 0xff);
      this.pending >>>= 8;
      this.pendingBits -= 8;
    }
  }

  /** Flush the partial last byte (zero-padded) and return the written bytes. */
  finish(): Uint8Array {
    if (this.pendingBits > 0) {
      this.pushByte(this.pending & 0xff);
      this.pending = 0;
      this.pendingBits = 0;
    }
    return this.buffer.slice(0, this.byteLength);
  }

  private pushByte(byte: number): void {
    if (this.byteLength === this.buffer.length) {
      const grown = new Uint8Array(this.buffer.length * 2);
      grown.set(this.buffer);
      this.buffer = grown;
    }
    this.buffer[this.byteLength] = byte;
    this.byteLength += 1;
  }
}
