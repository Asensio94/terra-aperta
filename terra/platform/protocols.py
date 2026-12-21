"""The extensible protocol registry. A protocol is data: version, fields with units and validations, instructions,
effort, exclusions, evidence, review rules, result and translations. docs/plataforma.js renders and validates any
protocol from this description, so an ordinary new protocol needs no change to navigation or storage
(tests/test_platform.py adds one and checks it).

Outcome vocabulary shared by every protocol: none of these values is proof of biological absence.
"""
from __future__ import annotations

T = lambda es, fr: {"es": es, "fr": fr}  # noqa: E731

OUTCOMES = {
    "detected": T("Detectado", "Détecté"),
    "searched_not_detected": T("Busqué y no detecté", "Cherché sans détecter"),
    "not_searched": T("No busqué", "Pas cherché"),
    "not_determinable": T("No determinable", "Non déterminable"),
    "no_visit": T("Sin visita", "Sans visite"),
}

COMMON_EFFORT = [
    {"id": "origin", "type": "choice", "required": True, "label": T("Origen de la visita", "Origine de la visite"),
     "help": T("Turno fijo: la visita que te toca en el calendario de la campaña. Sugerencia: te la propuso Terra Aperta. "
               "Iniciativa propia: viniste por tu cuenta.",
               "Créneau fixe : la visite prévue au calendrier de la campagne. Suggestion : Terra Aperta te l’a proposée. "
               "Initiative personnelle : tu es venu de toi-même."),
     "options": {"scheduled": T("Turno fijo", "Créneau fixe"), "suggested": T("Sugerencia", "Suggestion"),
                 "spontaneous": T("Iniciativa propia", "Initiative personnelle")}},
    {"id": "minutes", "type": "number", "unit": "min", "min": 1, "max": 600, "required": True,
     "label": T("Minutos de observación", "Minutes d’observation")},
    {"id": "conditions", "type": "choice", "required": True, "label": T("Condiciones", "Conditions"),
     "help": T("Lo bien que se podía observar: luz, lluvia, viento o niebla.",
               "À quel point on pouvait observer : lumière, pluie, vent ou brouillard."),
     "options": {"good": T("Buenas", "Bonnes"), "partial": T("Visibilidad parcial", "Visibilité partielle"),
                 "poor": T("Malas", "Mauvaises")}},
    {"id": "complete", "type": "choice", "required": True, "label": T("Observación", "Observation"),
     "help": T("Completa: la hiciste entera, sin cortarla. Parcial: la cortaste antes de tiempo o te saltaste algo.",
               "Complète : faite en entier, sans l’interrompre. Partielle : interrompue avant la fin ou avec un oubli."),
     "options": {"complete": T("Completa", "Complète"), "partial": T("Parcial", "Partielle")}},
]

PROTOCOLS = [
    {"id": "viriditas", "version": "1.0", "formal": True, "group": "plants",
     "name": T("Viriditas · primera hoja del haya", "Viriditas · première feuille du hêtre"),
     "instructions": T("Desde un camino permitido, busca la rama de referencia por su foto. Anota el estado más avanzado. "
                       "Sin bridas ni marcas.",
                       "Depuis un chemin autorisé, retrouve le rameau de référence grâce à sa photo. Note le stade le plus "
                       "avancé. Sans collier ni marque."),
     "fields": [
         {"id": "series", "type": "text", "required": True, "pattern": "^[A-Za-z0-9-]{2,24}$",
          "label": T("Código de serie", "Code de série")},
         {"id": "state", "type": "choice", "required": True, "label": T("Estado", "Stade"),
          "options": {"A": T("A · escamas cerradas", "A · écailles fermées"), "B": T("B · escamas separadas", "B · écailles écartées"),
                      "C": T("C · punta verde", "C · pointe verte"), "D": T("D · primera lámina abierta", "D · premier limbe étalé"),
                      "I": T("I · indeterminada", "I · indéterminée")}},
         {"id": "reason_i", "type": "text", "required_if": {"state": "I"}, "label": T("Motivo de I", "Raison de I")},
         {"id": "damage", "type": "choice", "required": True, "label": T("Daño", "Dégâts"),
          "options": {"ninguno": T("Ninguno", "Aucun"), "helada": T("Helada", "Gel"), "ramoneo": T("Ramoneo", "Abroutissement"),
                      "rotura": T("Rotura", "Casse"), "otro": T("Otro", "Autre"), "no_evaluable": T("No evaluable", "Non évaluable")}},
     ],
     "effort": COMMON_EFFORT, "evidence": ["photo_general", "photo_detail"],
     "exclusions": T("Una rama perdida cierra la serie; una sustituta se analiza aparte.",
                     "Un rameau perdu clôt la série ; un remplaçant est analysé à part."),
     "review": {"second_reading": "blind", "on_disagreement": "third_reading", "persisting": "I"},
     "result": "interval_D"},
    {"id": "birds-timed", "version": "1.0", "formal": False, "group": "birds",
     "name": T("Aves · escucha de duración conocida", "Oiseaux · écoute de durée connue"),
     "instructions": T("Elige un punto en un camino, escucha el tiempo indicado y anota si la lista es completa. No uses reclamos.",
                       "Choisis un point sur un chemin, écoute la durée indiquée et note si la liste est complète. Pas d’appels."),
     "fields": [
         {"id": "list_type", "type": "choice", "required": True, "label": T("Lista de aves", "Liste d’oiseaux"),
          "help": T("Completa: anotaste todas las aves que detectaste, no solo las que te llamaron la atención. "
                    "Parcial: solo algunas.",
                    "Complète : tu as noté tous les oiseaux détectés, pas seulement ceux qui t’ont frappé. "
                    "Partielle : seulement certains."),
          "options": {"complete": T("Completa (todo lo detectado)", "Complète (tout ce qui est détecté)"),
                      "partial": T("Parcial", "Partielle")}},
         {"id": "outcome", "type": "outcome", "required": True, "label": T("Resultado", "Résultat")},
         {"id": "count", "type": "number", "unit": "aves", "unit_label": T("aves", "oiseaux"), "min": 0, "max": 9999, "required_if": {"outcome": "detected"},
          "label": T("Individuos contados", "Individus comptés")},
         {"id": "uncertain", "type": "number", "unit": "detecciones", "unit_label": T("detecciones", "détections"), "min": 0, "max": 999,
          "label": T("Detecciones inciertas", "Détections incertaines")},
     ],
     "effort": COMMON_EFFORT, "evidence": [],
     "exclusions": T("Una lista parcial no se compara como completa.", "Une liste partielle n’est pas comparée à une complète."),
     "review": {"second_reading": "none", "on_disagreement": "none", "persisting": "not_determinable"},
     "result": "count_per_effort"},
    {"id": "flower-visits", "version": "1.0", "formal": False, "group": "insects",
     "name": T("Visitas a flores cronometradas (práctica libre)", "Visites florales chronométrées (pratique libre)"),
     "instructions": T("Práctica libre, no el protocolo formal verificado: elige una flor visible desde el camino y cuenta "
                       "visitas durante el tiempo indicado. Cero es un resultado válido.",
                       "Pratique libre, pas le protocole formel vérifié : choisis une fleur visible depuis le chemin et compte "
                       "les visites pendant la durée indiquée. Zéro est un résultat valide."),
     "fields": [
         {"id": "flower_phase", "type": "choice", "required": True, "label": T("Fase floral", "Phase florale"),
          "options": {"bud": T("Botón", "Bouton"), "open": T("Abierta", "Ouverte"), "fading": T("Marchita", "Fanée")}},
         {"id": "resource", "type": "text", "required": True, "label": T("Recurso floral (planta)", "Ressource florale (plante)")},
         {"id": "visits", "type": "number", "unit": "visitas", "unit_label": T("visitas", "visites"), "min": 0, "max": 9999, "required": True,
          "label": T("Visitas", "Visites")},
         {"id": "insect_group", "type": "choice", "required": True, "label": T("Grupo", "Groupe"),
          "options": {"bees": T("Abejas", "Abeilles"), "flies": T("Moscas", "Mouches"), "butterflies": T("Mariposas", "Papillons"),
                      "other": T("Otros", "Autres"), "none": T("Ninguno", "Aucun")}},
     ],
     "effort": COMMON_EFFORT, "evidence": [],
     "exclusions": T("Con lluvia o viento, la parada se anota como omitida.", "Par pluie ou vent, l’arrêt est noté omis."),
     "review": {"second_reading": "none", "on_disagreement": "none", "persisting": "not_determinable"},
     "result": "visits_per_10min"},
    {"id": "water-photo", "version": "1.0", "formal": False, "group": "habitat",
     "name": T("Agua y paisaje · foto repetida del tramo", "Eau et paysage · photo répétée du tronçon"),
     "instructions": T("Desde un acceso permitido, repite el encuadre del tramo. Separa lo que ves del caudal medido y de la franqueabilidad.",
                       "Depuis un accès autorisé, refais le cadrage du tronçon. Sépare ce que tu vois du débit mesuré et de la franchissabilité."),
     "fields": [
         {"id": "continuity", "type": "choice", "required": True, "label": T("Continuidad aparente", "Continuité apparente"),
          "options": {"continuous": T("Continua", "Continue"), "pools": T("Pozas aisladas", "Mouilles isolées"),
                      "dry": T("Seco", "À sec"), "not_visible": T("No visible", "Non visible")}},
         {"id": "outcome", "type": "outcome", "required": True, "label": T("Resultado", "Résultat")},
     ],
     "effort": COMMON_EFFORT, "evidence": ["photo_general"],
     "exclusions": T("No es una medida de caudal ni de paso de peces.", "Ce n’est ni une mesure de débit ni de passage des poissons."),
     "review": {"second_reading": "none", "on_disagreement": "none", "persisting": "not_determinable"},
     "result": "photo_series"},
    {"id": "custody-casual", "version": "1.0", "formal": False, "group": "habitat", "submit": False,
     "name": T("Custodia · hallazgo casual", "Garde · découverte fortuite"),
     "instructions": T("Mantén distancia, no toques ni muevas nada y no atribuyas causa. Usa el canal oficial del territorio; "
                       "aquí no se envía nada ni se guarda la posición.",
                       "Garde tes distances, ne touche ni ne déplace rien et n’attribue pas de cause. Utilise le canal officiel "
                       "du territoire ; rien n’est envoyé ici et la position n’est pas gardée."),
     "fields": [{"id": "channel_used", "type": "choice", "required": True, "label": T("Canal oficial", "Canal officiel"),
                 "options": {"yes": T("Contactado", "Contacté"), "no": T("No contactado", "Non contacté")}}],
     "effort": [], "evidence": [],
     "exclusions": T("Sin campaña con permisos, superficie, esfuerzo, persistencia y detectabilidad no se calcula mortalidad.",
                     "Sans campagne avec autorisations, surface, effort, persistance et détectabilité, aucune mortalité n’est calculée."),
     "review": {"second_reading": "none", "on_disagreement": "none", "persisting": "none"},
     "result": "none"},
]

# Official orientation for casual finds: verification pending, so the page says it instead of naming a channel.
CUSTODY_CHANNELS = {
    "ES": {"status": "to_verify", "general_emergency": "112", "name": T("Cantabria (España)", "Cantabrie (Espagne)"),
           "note": T("Canal de fauna de Cantabria pendiente de verificar el 19-12-2026. Ante peligro, 112.",
                     "Canal faune de Cantabrie à vérifier (19-12-2026). En cas de danger, 112.")},
    "FR": {"status": "to_verify", "general_emergency": "112", "name": T("Francia", "France"),
           "note": T("Orientación oficial francesa pendiente de verificar el 19-12-2026. Ante peligro, 112.",
                     "Orientation officielle française à vérifier (19-12-2026). En cas de danger, 112.")},
}
