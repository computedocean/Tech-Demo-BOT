import { Separator } from "@/components/ui/separator.tsx"

export function DeskFooter() {
  return (
    <footer className="mt-6 space-y-3 text-sm leading-relaxed text-muted-foreground">
      <Separator />
      <p>
        Independent demo, not affiliated with AC-Scanner, QubitAC, or NIST. The default path is synthetic example
        data. A live scan is opt-in, requires the authorization checkbox, and is a passive TLS handshake on port 443
        only.
      </p>
      <p>
        Inspired by{" "}
        <a className="underline underline-offset-2" href="https://github.com/qubitac/AC-Scanner" rel="noreferrer">
          AC-Scanner
        </a>
        . The upstream license is AGPL-3.0. This desk is an independent implementation and is not a copy of
        AC-Scanner.
      </p>
      <p>
        The IANA name for the common post-quantum hybrid group is X25519MLKEM768 (code point 4588, RFC 10024). When
        the TLS runtime cannot read the negotiated group, this desk reports it as unknown and does not guess it from
        the cipher suite. Bun’s BoringSSL build often returns an empty ephemeral-key object; that stays unknown unless
        optional OpenSSL 3.5+ <span className="font-mono text-xs">s_client</span> output includes “Negotiated TLS1.3
        group”.
      </p>
    </footer>
  )
}
