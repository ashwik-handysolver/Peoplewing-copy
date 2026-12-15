import { useEffect, useState } from "react";
import { Droplets, Cloud, CloudRain, CloudSnow, Sun, CloudSun, CloudFog, CloudLightning } from "lucide-react";

interface WeatherData {
  temp: number;
  rain: number; // precipitation probability %
  code: number;
}

const CACHE_KEY = "peoplewing-weather-cache";
const CACHE_TTL = 30 * 60 * 1000; // 30 min

function pickIcon(code: number) {
  // Open-Meteo WMO codes
  if (code === 0) return Sun;
  if ([1, 2].includes(code)) return CloudSun;
  if (code === 3) return Cloud;
  if ([45, 48].includes(code)) return CloudFog;
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return CloudRain;
  if ([71, 73, 75, 77, 85, 86].includes(code)) return CloudSnow;
  if ([95, 96, 99].includes(code)) return CloudLightning;
  return Cloud;
}

async function fetchWeather(lat: number, lng: number): Promise<WeatherData> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,precipitation_probability&timezone=auto`;
  const res = await fetch(url);
  const json = await res.json();
  return {
    temp: Math.round(json.current?.temperature_2m ?? 0),
    rain: Math.round(json.current?.precipitation_probability ?? 0),
    code: json.current?.weather_code ?? 0,
  };
}

function getCoords(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve) => {
    // Default: Delhi, India (fallback)
    const fallback = { lat: 28.6139, lng: 77.209 };
    if (!("geolocation" in navigator)) return resolve(fallback);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(fallback),
      { timeout: 5000, maximumAge: 60 * 60 * 1000 }
    );
  });
}

export default function WeatherWidget() {
  const [data, setData] = useState<WeatherData | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) {
          const { ts, data: d } = JSON.parse(cached);
          if (Date.now() - ts < CACHE_TTL) {
            setData(d);
            return;
          }
        }
        const { lat, lng } = await getCoords();
        const d = await fetchWeather(lat, lng);
        if (cancelled) return;
        setData(d);
        localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: d }));
      } catch {
        /* silent */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data) return null;

  const Icon = pickIcon(data.code);

  return (
    <div
      className="hidden lg:flex items-center gap-3 rounded-full border border-border/60 bg-gradient-to-r from-primary/5 via-background/40 to-primary/5 backdrop-blur-sm pl-2.5 pr-3.5 py-1.5 shadow-sm"
      aria-label={`Current weather: ${data.temp} degrees, ${data.rain}% chance of rain`}
    >
      <div className="flex items-center gap-1.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <span className="text-sm font-semibold text-foreground tabular-nums leading-none">
          {data.temp}°
        </span>
      </div>
      <span className="h-4 w-px bg-border/70" />
      <div className="flex items-center gap-1 text-muted-foreground">
        <Droplets className="h-3.5 w-3.5 text-sky-500" />
        <span className="text-xs font-medium tabular-nums leading-none">{data.rain}%</span>
      </div>
    </div>
  );
}
