import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

// Slim store-wide message, managed in Admin -> Marketing -> Announcement bar.
const AnnouncementBar = () => {
  const [announcement, setAnnouncement] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get('settings')
      .then((res) => {
        const a = res.data?.data?.announcement;
        if (!cancelled && a?.enabled && a.text) setAnnouncement(a);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!announcement) return null;

  const isExternal = /^https?:\/\//i.test(announcement.link || '');
  const text = <span>{announcement.text}</span>;

  return (
    <div className="bg-black px-4 py-2 text-center text-xs font-medium text-white sm:text-sm">
      {announcement.link ? (
        isExternal ? (
          <a href={announcement.link} className="underline-offset-2 hover:underline">
            {text}
          </a>
        ) : (
          <Link to={announcement.link} className="underline-offset-2 hover:underline">
            {text}
          </Link>
        )
      ) : (
        text
      )}
    </div>
  );
};

export default AnnouncementBar;
