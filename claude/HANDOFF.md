# Übergabe

**Live: <https://japancrew26.netlify.app>** · 142 Tests grün · TypeScript strict ohne Fehler

```bash
npx netlify-cli deploy --prod --dir=dist --functions=netlify/functions
```

---

## Was diesmal dazugekommen ist

### 1. Nara war zu viel Zeit — jetzt steht es zur Wahl

Nachgerechnet, nicht geschätzt: Die sieben Nara-Ziele liegen **alle innerhalb von
1,2 km** und brauchen zusammen **280 von 670 verfügbaren Minuten**. Der zweite
Nara-Tag ist damit ein halber Tag Inhalt und die teuerste Stelle der Reise.

`CLAUDE.md` hatte zwei Nara-Nächte als unantastbar gesetzt. Diese Zeile ist
geändert: Nara darf auf eine Nacht schrumpfen, nie auf null. Tokio und Kyoto
bleiben als Untergrenze stehen.

Vorentschieden ist trotzdem nichts. Die Vorauswahl bleibt der Fuji-Wetterpuffer;
Nara ist eine Option unter *Reise → Tage tauschen*, mit sichtbarer Folge und
jederzeit umkehrbar.

### 2. Tage tauschen statt nur streichen

Einen Tag zu streichen brachte bisher nichts — der Kalender rückte nur zusammen.
Jetzt gibt es die Gegenrichtung: Wer einen **zweiten** Tag abgibt, bekommt ihn
woanders zurück. Drei Zusatztage stehen bereit (dritter Tokio-Stadttag, dritter
Kyoto-Tag, zweiter Osaka-Tag). Die Rechnung bleibt immer bei 16 Reisetagen:

    gestrichen = eingesetzt + 1

Der stärkste Vorschlag steht schon oben in der Reise-Ansicht:

> **Zweiter Nara-Tag** füllt nur 42 % und **Ruhiger Ghibli-Tag** füllt nur 61 %
> seines Tages. Als **Dritter Tokio-Stadttag** eingesetzt, passen **12 Ziele mehr**
> in die Reise (7 ziehen sofort um).
>
> 70 → 82 geplant · Muss-Ziele übrig 6 → 3

Ein Tippen setzt beides um: Kalender und Umzüge. Danach steht in der Tagesbilanz
wirklich 82 — der Vorschlag verspricht nichts, was er nicht einlöst; ein Test
prüft genau das.

### 3. Fußläufige Gruppen ("Blobs")

Deine Beobachtung war der Kern: Viele Listeneinträge sind Fotospots, und dann
läuft man fünf Minuten zum nächsten. Als Einzelziele gerechnet sah das nach einem
unmöglichen Tag aus.

Jetzt wird alles, was höchstens 600 m auseinanderliegt, als **ein Spaziergang**
geplant und angezeigt: eine Anfahrt, danach nur noch Fußwege.

- **Heute** zeigt statt vierzehn Zeilen einen Block: *Higashiyama · 09:05–12:43 ·
  14 Ziele zu Fuß · 55 min Weg dazwischen · 2,1 km Ausdehnung · 3 Fotostopps*.
- **Karte** sagt unter jedem Tag, was zusammengehört: *2 Fußgruppen: 13 Ziele in
  2,1 km, 2 Ziele in 277 m · 3 einzeln stehende Ziele.*
- Eine Gruppe wird nur auseinandergerissen, wenn die Zeit wirklich nicht reicht,
  und dann von unten nach Wichtigkeit.

Nebenwirkung: Ein neu hinzugefügter Ort, der fußläufig neben einem geplanten Ziel
liegt, landet jetzt auf **dessen** Tag statt auf einem leereren Tag 26 km weiter.
Er kostet dort nur seine Aufenthaltsdauer, keine zweite Anfahrt.

### 4. Die KI schaut auf die ganze Route, nicht nur auf einen Tag

Neu: `/api/route-review`. Sie bekommt alle 16 Tage verdichtet — Zeitfenster,
Inhalt, Ausdehnung, Fußgruppen — plus die Listen der streichbaren und der
einsetzbaren Bausteine, und antwortet mit Vorschlägen zur **Tagesverteilung**.

Arbeitsteilung, bewusst getrennt:

| | rechnet | kostet | läuft |
|---|---|---|---|
| `balance.ts` | was zeitlich sicher passt | nichts | dauernd, ~30 ms |
| `/api/route-review` | was eine Rechnung nicht weiß | Kontingent | nur auf Tippen |

Erfundene Baustein-Nummern überleben die Prüfung nicht: Ein Hinweis auf eine
Nummer, die es nicht gibt, bleibt lesbar, bekommt aber keinen Knopf.

**Nicht automatisch, wie besprochen.** Die Route-Prüfung feuert nur auf
*Route prüfen lassen*.

### 5. Orte hinzufügen funktioniert jetzt

Die Ursache war eindeutig und reproduzierbar: Ein aus der Maps-App geteilter Ort
löst zu einer URL wie `/maps/place/清水寺/data=!4m2!3m1!1s0x…` auf. Darin steht
die Google-interne Feature-ID — **keine Koordinate**. Ohne Koordinate hat die App
abgebrochen. Die Seite nachzuladen hilft nicht, ohne JavaScript liefert Google
einen Platzhalter-Kartenausschnitt (getestet: Mittelpunkt lag in Österreich).

Jetzt wird der Name aus dem Link gezogen und über OpenStreetMap geokodiert —
frei, ohne Schlüssel, auf Japan eingegrenzt, auch mit japanischer Schreibweise.
Gegen die echte Route geprüft:

```
?link=…/maps/place/%E6%B8%85%E6%B0%B4%E5%AF%BA/data=!4m2!3m1!1s0x60…
→ 34.994303, 135.7844389 · „Kiyomizu-dera, Kiyomizu Slope, 清水一丁目, …"
```

Und es geht auch ganz ohne Link: Name eintippen, *Ort über den Namen finden*.
Die gefundene Adresse steht daneben, damit du den Treffer prüfen kannst, die
Region wird aus dem nächstgelegenen bekannten Ort abgeleitet.

---

## Was du entscheiden musst

1. **Deployen?** Ist gebaut und lokal gegen `netlify dev` mit allen vier
   Funktionen geprüft, aber wie besprochen nicht von selbst hochgeladen.
2. **Den Tausch übernehmen oder nicht.** Nara auf eine Nacht plus dritter
   Tokio-Tag ist der rechnerisch beste Stand, aber es ist deine Reise.
3. **`AI_API_KEY` in Netlify setzen**, sonst bleibt die Routenprüfung unsichtbar
   (die App sagt das ehrlich, statt so zu tun als sei sie da).

## Was offen bleibt

- Der Netlify-Token aus dem Chatverlauf gilt weiter als kompromittiert.
- Ghibli Park und Ghibli-Museum laufen über Verlosungen, Monate im Voraus.
- Shoraian und Muromachi Kaji brauchen Reservierungen.
- Öffnungszeiten der Food-Spots im Oktober 2026 nachprüfen.
- Haneda-Terminal klären, sobald bekannt.
