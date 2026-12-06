// Printable ticket modelled on the organiser's physical ticket: tear-off stub (left) + trip details (right).
// Text in Amharic comes from the journey's `ticket` settings. Optional images (put them in frontend/public):
//   /logo.png       fellowship logo
//   /ticket-bg.jpg  photo of the church, shown behind the right-hand side
export default function Ticket({ booking, number }) {
  const t = booking.journey?.ticket || {};
  const no = String(number).padStart(3, '0');
  const hideOnError = (e) => { e.currentTarget.style.display = 'none'; };

  return (
    <div className="ticket-scroll">
      <div className="ticket" lang="am">
        <div className="tk-stub">
          <img className="tk-logo" src="/logo.png" alt="" onError={hideOnError} />
          <div className="tk-org">{t.orgLine1}<br />{t.orgLine2}</div>
          <dl className="tk-fields">
            <div><dt>ስም</dt><dd>{booking.fullName}</dd></div>
            <div><dt>ስልክ ቁጥር</dt><dd>{booking.phone}</dd></div>
            <div><dt>ዲፓርትመንት</dt><dd>{booking.department}</dd></div>
            <div><dt>ባች</dt><dd>{booking.batch}</dd></div>
          </dl>
          <div className="tk-no"><span>ቁጥር:</span><b>{no}</b></div>
        </div>

        <div className="tk-main">
          <img className="tk-logo tk-logo-main" src="/logo.png" alt="" onError={hideOnError} />
          <div className="tk-orgline">{t.orgLine1} {t.orgLine2}</div>
          <div className="tk-title">{t.title}</div>
          <dl className="tk-info">
            <div><dt>መነሻ ቦታ</dt><dd>{t.departurePlace}</dd></div>
            <div><dt>መነሻ ሰአት</dt><dd>{t.departureTime}</dd></div>
            <div><dt>መመለሻ ሰአት</dt><dd>{t.returnTime}</dd></div>
            <div><dt>የጉዞ ቀን</dt><dd>{t.travelDate}</dd></div>
          </dl>
          <div className="tk-price"><span>የጉዞ ዋጋ</span><b>{t.priceText}</b></div>
          <div className="tk-no tk-no-main"><span>ቁጥር:</span><b>{no}</b></div>
        </div>
      </div>
    </div>
  );
}
