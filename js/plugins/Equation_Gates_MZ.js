/*:
 * @target MZ
 * @plugindesc v0.3 EquationGates (Kl.7) – Gleichungs-Gates mit Zufallszahlen, Energie-Kosten, Retry mit neuen Zahlen, Belohnung. HARTE GRENZE: Nur korrekt = Weiterkommen. Energie wird auf 0 geklemmt.
 * @author ChatGPT
 *
 * @help
 * Plugin Command: eqGate
 * - erzeugt eine Gleichung (Form wählbar)
 * - fragt x per Input Number ab
 * - prüft Eingabe gegen Lösung
 * - bei falsch: Energie -= cost (min. 0), neue Zahlen, erneute Abfrage (solange Energie > 0)
 * - bei Energie 0: Gate bleibt geschlossen (keine Eingabe mehr, kein Durchlassen)
 *
 * Hinweis:
 * - Dieses Plugin registriert den Command unter beiden Namen:
 *   "EquationGates_MZ" und "Equation_Gates_MZ"
 *   (damit es unabhängig vom im Eventlog verwendeten Plugin-Key funktioniert)
 */

/*~struct~eqGate:
 * (leer, nur Marker)
 */

/*:
 * @command eqGate
 * @text Gleichungs-Gate (Kl.7)
 *
 * @arg form
 * @text Form
 * @type select
 * @option ax+b=c
 * @value ax_plus_b
 * @option a(x+b)=c
 * @value a_times_x_plus_b
 * @option (x+b)/a=c
 * @value x_plus_b_div_a
 * @default ax_plus_b
 *
 * @arg aMin
 * @type number
 * @default 2
 * @arg aMax
 * @type number
 * @default 7
 * @arg bMin
 * @type number
 * @default -10
 * @arg bMax
 * @type number
 * @default 10
 * @arg xMin
 * @type number
 * @default 1
 * @arg xMax
 * @type number
 * @default 9
 *
 * @arg inputVarId
 * @text Eingabe-Variable (x)
 * @type variable
 * @default 5
 * @arg digits
 * @type number
 * @default 2
 *
 * @arg energyVarId
 * @text Energie-Variable
 * @type variable
 * @default 6
 * @arg energyCostWrong
 * @text Kosten pro Fehler
 * @type number
 * @default 1
 *
 * @arg pointsVarId
 * @text Punkte-Variable (optional)
 * @type variable
 * @default 7
 * @arg pointsAdd
 * @text Punkte bei Erfolg
 * @type number
 * @default 1
 *
 * @arg successSwitchId
 * @text Erfolgsschalter
 * @type switch
 * @default 1
 * @arg allowPassWhenNoEnergy
 * @text Bei 0 Energie passieren lassen (IGNORIERT – harte Grenze)
 * @type boolean
 * @default false
 *
 * @arg rewardType
 * @text Belohnungstyp
 * @type select
 * @option keine
 * @value none
 * @option Item
 * @value item
 * @option Waffe
 * @value weapon
 * @option Rüstung
 * @value armor
 * @default none
 * @arg rewardId
 * @text Belohnungs-ID
 * @type number
 * @default 0
 * @arg rewardAmount
 * @text Menge
 * @type number
 * @default 0
 *
 * @arg promptPrefix
 * @text Prefix-Text
 * @type string
 * @default Station
 * @arg successText
 * @text Text bei Erfolg
 * @type string
 * @default Richtig.
 * @arg wrongText
 * @text Text bei Fehler (nutzt {E})
 * @type string
 * @default Nicht korrekt. Energie jetzt: {E}. Neue Aufgabe.
 * @arg noEnergyText
 * @text Text bei 0 Energie
 * @type string
 * @default Keine Energie mehr. Du musst später wiederkommen.
 *
 * @arg varAId
 * @text a in Variable schreiben (optional)
 * @type variable
 * @default 1
 * @arg varBId
 * @text b in Variable schreiben (optional)
 * @type variable
 * @default 2
 * @arg varCId
 * @text c in Variable schreiben (optional)
 * @type variable
 * @default 3
 * @arg varXId
 * @text Lösung x in Variable schreiben (optional)
 * @type variable
 * @default 4
 */

(() => {
  "use strict";

  const PLUGIN_NAMES = ["EquationGates_MZ", "Equation_Gates_MZ"];

  function randInt(min, max) {
    min = Math.floor(Number(min));
    max = Math.floor(Number(max));
    const a = Math.min(min, max);
    const b = Math.max(min, max);
    return a + Math.floor(Math.random() * (b - a + 1));
  }

  function fmtSigned(n) {
    const v = Number(n);
    return v < 0 ? `- ${Math.abs(v)}` : `+ ${v}`;
  }

  function generateEquation(form, ranges) {
    const maxTry = 80;

    for (let i = 0; i < maxTry; i++) {
      const a = randInt(ranges.aMin, ranges.aMax);
      const b = randInt(ranges.bMin, ranges.bMax);

      if (form === "ax_plus_b") {
        const x = randInt(ranges.xMin, ranges.xMax);
        const c = a * x + b;
        return { a, b, c, x, text: `${a}x ${fmtSigned(b)} = ${c}` };
      }

      if (form === "a_times_x_plus_b") {
        const x = randInt(ranges.xMin, ranges.xMax);
        const c = a * (x + b);
        const inner = b < 0 ? `x - ${Math.abs(b)}` : `x + ${b}`;
        return { a, b, c, x, text: `${a}(${inner}) = ${c}` };
      }

      if (form === "x_plus_b_div_a") {
        const c = randInt(1, 12);
        const x = a * c - b;
        if (x >= ranges.xMin && x <= ranges.xMax) {
          const inner = b < 0 ? `x - ${Math.abs(b)}` : `x + ${b}`;
          return { a, b, c, x, text: `(${inner}) / ${a} = ${c}` };
        }
      }
    }

    const a = 2, b = 3, x = 5;
    return { a, b, c: a * x + b, x, text: `${a}x + ${b} = ${a * x + b}` };
  }

  function gainReward(type, id, amount) {
    const n = Number(amount || 0);
    const rid = Number(id || 0);
    if (n === 0 || rid <= 0) return;

    if (type === "item" && $dataItems[rid]) $gameParty.gainItem($dataItems[rid], n);
    if (type === "weapon" && $dataWeapons[rid]) $gameParty.gainItem($dataWeapons[rid], n);
    if (type === "armor" && $dataArmors[rid]) $gameParty.gainItem($dataArmors[rid], n);
  }

  function setVar(id, val) {
    const vid = Number(id);
    if (vid > 0) $gameVariables.setValue(vid, val);
  }

  function getEnergy(energyVarId) {
    return Number($gameVariables.value(Number(energyVarId)));
  }

  function setEnergyClamped(energyVarId, val) {
    const vid = Number(energyVarId);
    const clamped = Math.max(0, Number(val));
    if (vid > 0) $gameVariables.setValue(vid, clamped);
    return clamped;
  }

  function startAttempt(st) {
    const energyNow = getEnergy(st.energyVarId);

    // HARTE GRENZE: Bei Energie <= 0 keine neue Eingabe mehr starten
    if (energyNow <= 0) {
      if (st.noEnergyText) $gameMessage.add(st.noEnergyText);
      $gameTemp._eqGateState = null;
      return;
    }

    const eq = generateEquation(st.form, st.ranges);
    st.solution = eq.x;

    setVar(st.varAId, eq.a);
    setVar(st.varBId, eq.b);
    setVar(st.varCId, eq.c);
    setVar(st.varXId, eq.x);

    const prompt =
      `${st.promptPrefix}\nLöse: ${eq.text}\nGib x ein. (Energie: ${energyNow})`;

    $gameMessage.add(prompt);
    $gameMessage.setNumberInput(st.inputVarId, st.digits);
    $gameTemp._eqGateState = st;
  }

  if (!Window_NumberInput.prototype._eqGatesPatched) {
    Window_NumberInput.prototype._eqGatesPatched = true;

    const _processOk = Window_NumberInput.prototype.processOk;
    Window_NumberInput.prototype.processOk = function() {
      _processOk.call(this);

      const st = $gameTemp._eqGateState;
      if (!st || st.type !== "eqGate") return;

      const input = Number($gameVariables.value(st.inputVarId));
      const ok = input === Number(st.solution);

      if (ok) {
        if (Number(st.pointsVarId) > 0) {
          const pid = Number(st.pointsVarId);
          $gameVariables.setValue(pid, Number($gameVariables.value(pid)) + Number(st.pointsAdd));
        }
        if (st.successSwitchId > 0) $gameSwitches.setValue(st.successSwitchId, true);

        gainReward(st.rewardType, st.rewardId, st.rewardAmount);

        if (st.successText) $gameMessage.add(st.successText);
        $gameTemp._eqGateState = null;
        return;
      }

      // falsch -> Energie reduzieren, aber nie unter 0
      const energyBefore = getEnergy(st.energyVarId);
      const energyAfter = setEnergyClamped(st.energyVarId, energyBefore - Number(st.energyCostWrong));

      if (energyAfter > 0) {
        if (st.wrongText) $gameMessage.add(st.wrongText.replace("{E}", String(energyAfter)));
        startAttempt(st);
        return;
      }

      // Energie 0 -> hart blockieren
      if (st.noEnergyText) $gameMessage.add(st.noEnergyText);
      $gameTemp._eqGateState = null;
    };
  }

  function registerEqGate(pluginKey) {
    PluginManager.registerCommand(pluginKey, "eqGate", function(args) {
      const st = {
        type: "eqGate",
        form: String(args.form || "ax_plus_b"),

        ranges: {
          aMin: Number(args.aMin || 2),
          aMax: Number(args.aMax || 7),
          bMin: Number(args.bMin || -10),
          bMax: Number(args.bMax || 10),
          xMin: Number(args.xMin || 1),
          xMax: Number(args.xMax || 9),
        },

        varAId: Number(args.varAId || 0),
        varBId: Number(args.varBId || 0),
        varCId: Number(args.varCId || 0),
        varXId: Number(args.varXId || 0),

        inputVarId: Number(args.inputVarId || 1),
        digits: Number(args.digits || 2),

        energyVarId: Number(args.energyVarId || 6),
        energyCostWrong: Number(args.energyCostWrong || 1),

        pointsVarId: Number(args.pointsVarId || 0),
        pointsAdd: Number(args.pointsAdd || 1),

        successSwitchId: Number(args.successSwitchId || 0),

        // harte Grenze: wird bewusst ignoriert (Kompatibilitätsfeld bleibt)
        allowPassWhenNoEnergy: false,

        rewardType: String(args.rewardType || "none"),
        rewardId: Number(args.rewardId || 0),
        rewardAmount: Number(args.rewardAmount || 0),

        promptPrefix: String(args.promptPrefix || "Station"),
        successText: String(args.successText || "Richtig."),
        wrongText: String(args.wrongText || "Nicht korrekt. Energie jetzt: {E}. Neue Aufgabe."),
        noEnergyText: String(args.noEnergyText || "Keine Energie mehr. Du musst später wiederkommen."),

        solution: null,
      };

      startAttempt(st);
      this.setWaitMode("message");
    });
  }

  for (const key of PLUGIN_NAMES) registerEqGate(key);
})();