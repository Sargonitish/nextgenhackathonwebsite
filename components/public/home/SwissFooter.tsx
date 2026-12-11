interface BuiltByData {
  name?: string;
  role?: string;
  portfolioUrl?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  show?: boolean;
}

interface SocialsData {
  instagram?: string;
  linkedin?: string;
  twitter?: string;
  website?: string;
  whatsapp?: string;
}

export default function SwissFooter({
  eventName,
  contactEmail,
  socials,
  builtBy,
}: {
  eventName: string;
  contactEmail?: string;
  socials?: SocialsData;
  builtBy?: BuiltByData;
}) {
  const showCredit = builtBy?.show !== false && Boolean(builtBy?.name || 'NITISH S');
  const creditName = builtBy?.name || 'NITISH S';
  const creditRole = builtBy?.role || 'Designed & built by';
  const portfolioUrl = builtBy?.portfolioUrl || 'http://nitishportfolio.xo.je/';
  const githubUrl = builtBy?.githubUrl || 'https://github.com/Sargonitish';
  const linkedinUrl = builtBy?.linkedinUrl || 'https://www.linkedin.com/in/nitish-ping-perfect';

  return (
    <footer className="bg-paper text-muted border-t border-rule">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-10 flex flex-col md:flex-row justify-between gap-6">
        <div className="space-y-2">
          <div className="font-grotesk text-base font-bold text-ink">{eventName}</div>
          <p className="text-sm">Tagore Engineering College, Chennai (2026)</p>
          {showCredit && (
            <p className="text-sm flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                {creditRole}{' '}
                <a
                  href={portfolioUrl}
                  target="_blank"
                  rel="noopener"
                  className="text-ink underline decoration-signal underline-offset-4 hover:text-signal"
                >
                  {creditName}
                </a>
              </span>
              {githubUrl && (
                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-signal"
                >
                  GitHub
                </a>
              )}
              {linkedinUrl && (
                <a
                  href={linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-signal"
                >
                  LinkedIn
                </a>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:items-end gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-5">
            <a href="#prizes" className="hover:text-ink py-1">
              Prizes
            </a>
            <a href="#tracks" className="hover:text-ink py-1">
              Tracks
            </a>
            <a href="#schedule" className="hover:text-ink py-1">
              Schedule
            </a>
            <a href="#rules" className="hover:text-ink py-1">
              Rules
            </a>
            <a href="#faq" className="hover:text-ink py-1">
              FAQ
            </a>
            <a href="#venue" className="hover:text-ink py-1">
              Venue
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {socials?.instagram && (
              <a
                href={socials.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-ink py-1"
              >
                Instagram
              </a>
            )}
            {socials?.linkedin && (
              <a
                href={socials.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-ink py-1"
              >
                LinkedIn
              </a>
            )}
            {socials?.twitter && (
              <a
                href={socials.twitter}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-ink py-1"
              >
                X / Twitter
              </a>
            )}
            {contactEmail && (
              <a href={`mailto:${contactEmail}`} className="hover:text-ink py-1">
                {contactEmail}
              </a>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
