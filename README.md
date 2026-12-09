# CnC-TA-Building_&_Off-Saver - HE

Tampermonkey-Script für **Command & Conquer: Tiberium Alliances**.

# Achtung! Wenn du dieses Script nutzen möchtest und zum Speichern deiner Angriffsformationen den Tiberium Alliances Formation Saver 2.3.3 aus dem SoO Script nutzt musst du diesen dort deaktivieren und durch den Tiberium Alliances Formation Saver hier aus der Reposity oder aus dem Scriptpack ersetzen.


Das Script erweitert das Spiel um zwei getrennte Speicherfunktionen:

- **Building Saver** – Speichern und Laden von Gebäudeaufstellungen
- **Off-Saver** – Speichern und Laden von Off-Formationen

---

## Funktionen

### 🏗️ Building Saver

Mit dem Building Saver können Gebäudeaufstellungen gespeichert und später wieder geladen werden.

Funktionen:

- Gebäudeaufstellung speichern
- Gespeicherte Aufstellungen laden
- Mehrere Aufstellungen speichern
- Eigene Namen für Speicherstände vergeben
- Speicherstände dauerhaft im Browser speichern
- Speicherstände können über **X** gelöscht werden

Die Gebäudeaufstellungen werden getrennt pro eigener Basis gespeichert.

---

### ⚔️ Off-Saver

Der Off-Saver ermöglicht das Speichern und Laden von Off-Formationen.

Funktionen:

- Off-Formation speichern
- Gespeicherte Formation laden
- Mehrere Formationen speichern
- Eigene Namen für Speicherstände vergeben
- Speicherstände dauerhaft im Browser speichern
- Speicherstände können über **X** gelöscht werden

Die gespeicherten Formationen werden getrennt von den Gebäudeaufstellungen verwaltet.


### Herkunft und Lizenz des Formation Savers

Der in diesem Repository zusätzlich bereitgestellte **CnC-TA-Formation-Saver** ist ein separates Script mit den im Scriptkopf genannten ursprünglichen Autoren **Panavia, KRS_L und DebitoSphere**. Er ist nicht Teil der von Harzi / Harzi66 selbst erstellten Building-&-Off-Saver-Komponenten und wird daher ausdrücklich **nicht** von der Harzi Free Use License erfasst. Für diesen Formation Saver gelten die Rechte und Lizenzbedingungen seiner ursprünglichen Urheber bzw. eine gegebenenfalls für ihn geltende gesonderte Lizenz. Die Harzi Free Use License beansprucht keine Rechte am ursprünglichen Formation-Saver-Code.

---

## Installation

Das Script benötigt:

- **Tampermonkey**
- einen aktuellen Browser
- **Command & Conquer: Tiberium Alliances**

### Installation über GitHub

Das Script kann direkt über die Raw-Datei installiert werden:

**CnC-TA-Building_&_Off-Saver - HE**

Nach der Installation wird das Script von GitHub automatisch über die hinterlegte `@updateURL` aktualisiert.

---

## Verwendung

Nach der Installation befindet sich die zusätzliche Funktion direkt im Spiel.

Je nach aktueller Ansicht stehen die entsprechenden Funktionen zur Verfügung:

- **LAYOUT** → Gebäudeaufstellungen
- **Formation** → Off-Formationen

Die jeweiligen Untermenüs werden geöffnet, wenn die entsprechende Schaltfläche ausgewählt wird.

Beim Wechsel zwischen den Ansichten werden nicht mehr benötigte Untermenüs automatisch geschlossen.

---

## Speicher

Die gespeicherten Daten werden lokal im Browser über `localStorage` gespeichert.

Dadurch bleiben die gespeicherten Aufstellungen auch nach einem Neustart des Browsers erhalten.

**Hinweis:** Beim Löschen der Browserdaten bzw. der Website-Daten können auch die gespeicherten Aufstellungen verloren gehen.

---

## Version

**Version: 1.2.5**

### Changelog

#### 1.0.7
- Erste veröffentlichte Version
- Building Saver integriert
- Off-Saver integriert
- Benannte Speicherstände
- Löschen einzelner Speicherstände
- Speicherung pro eigener Basis
- Permanente lokale Speicherung

---

## Hinweis

Dieses Script ist eine **Harzi Edition (HE)** für C&C Tiberium Alliances.

Die Nutzung erfolgt auf eigene Verantwortung.


## Lizenz

Die eigenen, von Harzi / Harzi66 erstellten Bestandteile dieses Projekts unterliegen der [Harzi Free Use License](LICENSE). Private und sonstige nicht-kommerzielle Nutzung ist kostenlos gestattet. Jede kommerzielle Nutzung dieser eigenen Bestandteile bedarf der vorherigen ausdrücklichen schriftlichen Erlaubnis von Harzi / Harzi66.

Eingebundene oder mitgelieferte Scripts, Bibliotheken, Frameworks, Assets und sonstige Fremdkomponenten sind ausdrücklich ausgenommen und behalten ihre jeweiligen Urheberrechts- und Lizenzbedingungen. Die Harzi Free Use License ersetzt oder beschränkt keine Rechte Dritter.
