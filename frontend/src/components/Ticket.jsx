// Printable ticket modelled on the organiser's designed ticket: gold tear-off stub (left) + church photo with trip details (right).
// Text comes from the journey's `ticket` settings (Admin -> Journey settings -> Printable ticket text).
// Artwork lives in frontend/public: /logo.png, /ticket-bg.jpg, /ticket-stub.jpg
export default function Ticket({ booking, number }) {
  const t = booking.journey?.ticket || {};
  const no = String(number).padStart(3, '0');
  const hideOnError = (e) => { e.currentTarget.style.display = 'none'; };
  const phones = String(t.contactPhones || '').split(/[\n,]+/).map((p) => p.trim()).filter(Boolean);

  return (
    <div className="ticket-scroll">
      <div className="ticket" lang="am">
        <div className="tk-stub">
          <div className="tk-org">{t.orgLine1}<br />{t.orgLine2}</div>
          <img className="tk-logo tk-logo-stub" src="/logo.png" alt="" onError={hideOnError} />
          <dl className="tk-fields">
            <div className="tk-f1"><dt>ስም</dt><dd>{booking.fullName}</dd></div>
            <div className="tk-f2"><dt>ስልክ ቁጥር</dt><dd>{booking.phone}</dd></div>
            <div className="tk-f3"><dt>ዲፓርትመንት</dt><dd>{booking.department}</dd></div>
            <div className="tk-f4"><dt>ባች</dt><dd>{booking.batch}</dd></div>
          </dl>
          <div className="tk-no tk-no-stub"><span>ቁጥር:</span><b>{no}</b></div>
        </div>

        <div className="tk-main">
          <div className="tk-orgline">{t.orgLine1} {t.orgLine2}</div>
          <img className="tk-logo tk-logo-main" src="/logo.png" alt="" onError={hideOnError} />
          <div className="tk-title">
            <span className="tk-title-1">{t.title}</span>
            {t.subtitle ? <span className="tk-title-2">{t.subtitle}</span> : null}
          </div>
          <dl className="tk-info">
            <div><dt>መነሻ ቦታ</dt><dd>{t.departurePlace}</dd></div>
            <div><dt>መነሻ ሰአት</dt><dd>{t.departureTime}</dd></div>
            <div><dt>መመለሻ ሰአት</dt><dd>{t.returnTime}</dd></div>
            <div><dt>የጉዞ ቀን</dt><dd>{t.travelDate}</dd></div>
          </dl>
          <div className="tk-price"><span>የጉዞ ዋጋ</span><b>{t.priceText}</b></div>
          {phones.length > 0 && (
            <div className="tk-contact"><span>ለበለጠ መረጃ</span>{phones.map((p) => <b key={p}>{p}</b>)}</div>
          )}
          <div className="tk-no tk-no-main"><span>ቁጥር:</span><b>{no}</b></div>
        </div>
      </div>
    </div>
  );
}
