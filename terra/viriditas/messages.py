"""Reasons shown to people, in Spanish and French. One entry per validation code; both languages take the same
placeholders (tests check it). Codes are stable identifiers: tests and reports refer to them, never to the wording.
"""
from __future__ import annotations


def kind_file(kind: str | None) -> str:
    return f"{kind}.csv" if kind else "—"


def M(es: str, fr: str) -> dict:
    return {"es": es, "fr": fr}


class _Blank(dict):
    """Fills every placeholder with an ellipsis: the template's wording without any record's data."""

    def __missing__(self, key):
        return "…"


def generic_reason(code: str, lang: str = "es") -> str:
    """The text of a code with its placeholders left blank, so it never carries data of an individual record."""
    return MESSAGES[code][lang].format_map(_Blank())


MESSAGES = {
    # ---- files and headers ----
    "sin_archivos": M("la carpeta «{carpeta}» no contiene ningún intercambio de Viriditas",
                      "le dossier « {carpeta} » ne contient aucun échange Viriditas"),
    "archivos_duplicados": M("hay dos archivos para el mismo intercambio (con y sin el prefijo FICTICIO_): una demostración no se mezcla con una campaña",
                             "deux fichiers pour le même échange (avec et sans le préfixe FICTICIO_) : une démonstration ne se mélange pas à une campagne"),
    "archivo_ilegible": M("no se puede leer «{archivo}»", "impossible de lire « {archivo} »"),
    "no_utf8": M("el archivo no está en UTF-8", "le fichier n’est pas en UTF-8"),
    "archivo_vacio": M("el archivo está vacío: falta la cabecera", "le fichier est vide : l’en-tête manque"),
    "archivo_ajeno": M("la cabecera no corresponde a esta plantilla (parece {parece}): archivo ajeno, no se importa",
                       "l’en-tête ne correspond pas à ce modèle (ressemble à {parece}) : fichier étranger, non importé"),
    "columna_repetida": M("la columna «{columna}» aparece dos veces", "la colonne « {columna} » apparaît deux fois"),
    "columna_prohibida_ubicacion": M("columna «{columna}» prohibida: las ubicaciones y coordenadas no viajan en los intercambios",
                                     "colonne « {columna} » interdite : les localisations et coordonnées ne circulent pas dans les échanges"),
    "columna_prohibida_identidad": M("columna «{columna}» prohibida: solo códigos locales, sin nombres ni datos de contacto",
                                     "colonne « {columna} » interdite : codes locaux uniquement, sans noms ni coordonnées de contact"),
    "columna_prohibida_imputacion": M("columna «{columna}» prohibida: no se imputa ninguna fecha (ni día central ni punto medio)",
                                      "colonne « {columna} » interdite : aucune date n’est imputée (ni jour central ni point médian)"),
    "satelite_por_serie": M("columna «{columna}» prohibida: el satélite mide un rodal y nunca se asigna a una serie, una rama o una yema",
                            "colonne « {columna} » interdite : le satellite mesure un peuplement et n’est jamais attribué à une série, un rameau ou un bourgeon"),
    "columna_desconocida": M("columna «{columna}» no prevista en la plantilla", "colonne « {columna} » non prévue par le modèle"),
    "columna_ausente": M("falta la columna «{columna}» de la plantilla", "la colonne « {columna} » du modèle manque"),
    "fila_mal_formada": M("la fila tiene {campos} campos y la plantilla {esperados}", "la ligne a {campos} champs et le modèle {esperados}"),
    "id_vacio": M("el identificador está vacío", "l’identifiant est vide"),
    "clave_duplicada": M("identificador repetido con contenido distinto: duplicado conflictivo, no se sobrescribe",
                         "identifiant répété avec un contenu différent : doublon conflictuel, rien n’est écrasé"),
    "fila_duplicada": M("fila repetida idéntica: se cuenta una sola vez", "ligne répétée à l’identique : comptée une seule fois"),
    "mezcla_ficticio_real": M("hay series ficticias (F-) y reales en el mismo conjunto: una demostración no se importa como campaña",
                              "séries fictives (F-) et réelles dans le même jeu : une démonstration ne s’importe pas comme campagne"),
    "ficticio_sin_prefijo": M("el archivo se llama FICTICIO_ pero sus series no llevan el prefijo F-",
                              "le fichier s’appelle FICTICIO_ mais ses séries ne portent pas le préfixe F-"),
    # ---- shared field rules ----
    "campo_vacio": M("el campo «{columna}» es obligatorio", "le champ « {columna} » est obligatoire"),
    "fecha_invalida": M("«{columna}» = «{valor}» no es una fecha AAAA-MM-DD", "« {columna} » = « {valor} » n’est pas une date AAAA-MM-JJ"),
    "vocabulario": M("«{columna}» = «{valor}» no está permitido (valores: {permitidos})",
                     "« {columna} » = « {valor} » n’est pas autorisé (valeurs : {permitidos})"),
    "codigo_personal_invalido": M("«{columna}» debe ser un código local (letras, cifras y guiones), nunca un nombre ni una dirección",
                                  "« {columna} » doit être un code local (lettres, chiffres et tirets), jamais un nom ni une adresse"),
    "serie_huerfana": M("la serie «{serie}» no existe en series.csv: clave huérfana", "la série « {serie} » n’existe pas dans series.csv : clé orpheline"),
    "visita_inexistente": M("la visita «{visita}» no existe en visitas.csv: clave huérfana",
                            "la visite « {visita} » n’existe pas dans visitas.csv : clé orpheline"),
    "foto_inexistente": M("la foto «{foto}» no existe en fotos.csv: clave huérfana", "la photo « {foto} » n’existe pas dans fotos.csv : clé orpheline"),
    "foto_de_otra_visita": M("la foto «{foto}» pertenece a la visita «{visita}»", "la photo « {foto} » appartient à la visite « {visita} »"),
    # ---- series ----
    "cierre_antes_alta": M("la fecha de cierre es anterior a la de alta", "la date de clôture précède la date d’ouverture"),
    "cierre_sin_motivo": M("serie cerrada sin motivo de cierre", "série close sans motif de clôture"),
    "motivo_sin_cierre": M("hay motivo de cierre pero falta la fecha de cierre", "motif de clôture présent mais date de clôture absente"),
    "reconocimiento_pendiente": M("falta el resultado de la prueba de reconocimiento de la rama por su foto de referencia",
                                  "le résultat de l’essai de reconnaissance du rameau d’après sa photo de référence manque"),
    "reconocimiento_dudoso": M("reconocimiento previo dudoso: la serie se conserva y se señala",
                               "reconnaissance préalable douteuse : la série est conservée et signalée"),
    "rama_no_reconocida": M("una rama que no se reconoce por su foto de referencia no entra en el piloto",
                            "un rameau non reconnu d’après sa photo de référence n’entre pas dans le pilote"),
    "serie_previa_propia": M("la serie se declara sustituta de sí misma", "la série se déclare remplaçante d’elle-même"),
    "serie_previa_inexistente": M("la serie previa «{previa}» no existe", "la série précédente « {previa} » n’existe pas"),
    "sustituta_no_aparte": M("una rama sustituta se analiza aparte: «analisis» debe ser «aparte»",
                             "un rameau remplaçant est analysé à part : « analisis » doit valoir « aparte »"),
    "replica_en_principal": M("la región {region} es una réplica: nunca entra en el análisis principal",
                              "la région {region} est une réplique : elle n’entre jamais dans l’analyse principale"),
    "region_desactivada": M("{region} está desactivado para trabajo real hasta confirmar acceso, hayas y capacidad",
                            "{region} est désactivé pour le travail réel tant que l’accès, les hêtres et la capacité ne sont pas confirmés"),
    "arbol_repetido": M("el mismo árbol ya tiene la serie «{otra}»: una rama fija por árbol (una sustituta lleva serie_previa y va aparte)",
                        "le même arbre a déjà la série « {otra} » : un rameau fixe par arbre (un remplaçant porte serie_previa et va à part)"),
    # ---- visits ----
    "hora_ausente": M("falta la hora local de la visita", "l’heure locale de la visite manque"),
    "hora_invalida": M("la hora local «{valor}» no es HH:MM", "l’heure locale « {valor} » n’est pas HH:MM"),
    "zona_invalida": M("la zona horaria «{valor}» no es un identificador de zona (p. ej. Europe/Madrid)",
                       "le fuseau horaire « {valor} » n’est pas un identifiant de fuseau (p. ex. Europe/Paris)"),
    "zona_ausente": M("hay hora local pero falta la zona horaria", "heure locale présente mais fuseau horaire absent"),
    "minutos_ausentes": M("faltan los minutos de observación: el esfuerzo de esta visita no se suma ni se da por cero",
                          "les minutes d’observation manquent : l’effort de cette visite n’est ni additionné ni compté pour zéro"),
    "minutos_invalidos": M("«minutos» = «{valor}» no es un entero positivo", "« minutos » = « {valor} » n’est pas un entier positif"),
    "estado_sv": M("SV no es un estado: un turno sin visita se anota en turnos.csv y no crea ninguna observación",
                   "SV n’est pas un stade : un créneau sans visite se note dans turnos.csv et ne crée aucune observation"),
    "estado_es_dano": M("«{valor}» es un daño, no un estado: el daño va en su propia columna y no cambia el estado",
                        "« {valor} » est un dégât, pas un stade : le dégât va dans sa propre colonne et ne change pas le stade"),
    "estado_desconocido": M("estado «{valor}» no permitido (valores: {permitidos})", "stade « {valor} » non autorisé (valeurs : {permitidos})"),
    "i_sin_motivo": M("visita indeterminada (I) sin motivo: el motivo es obligatorio",
                      "visite indéterminée (I) sans raison : la raison est obligatoire"),
    "motivo_i_sin_i": M("hay motivo de I pero el estado es {estado}", "raison de I présente alors que le stade est {estado}"),
    "estado_sin_visibilidad": M("estado {estado} con visibilidad nula: sin ver la rama, la visita es I con su motivo",
                                "stade {estado} avec visibilité nulle : sans voir le rameau, la visite est I avec sa raison"),
    "dano_desconocido": M("«{columna}» = «{valor}» no está permitido (valores: {permitidos})",
                          "« {columna} » = « {valor} » n’est pas autorisé (valeurs : {permitidos})"),
    "visita_antes_alta": M("visita anterior al alta de la serie ({alta})", "visite antérieure à l’ouverture de la série ({alta})"),
    "visita_tras_cierre": M("visita posterior al cierre de la serie ({cierre})", "visite postérieure à la clôture de la série ({cierre})"),
    "visita_tras_perdida": M("visita posterior a la pérdida de la rama ({perdida}): la rama perdida cierra la serie «{serie}»; "
                             "una rama nueva abre otra serie con otro código",
                             "visite postérieure à la perte du rameau ({perdida}) : le rameau perdu clôt la série « {serie} » ; "
                             "un nouveau rameau ouvre une autre série avec un autre code"),
    "zonas_mezcladas": M("la serie mezcla zonas horarias ({zonas}): el orden por instante no puede resolverse",
                         "la série mélange des fuseaux horaires ({zonas}) : l’ordre par instant ne peut être établi"),
    "orden_indeterminado": M("dos visitas el {fecha} y falta una hora: el orden por instante no puede resolverse",
                             "deux visites le {fecha} et une heure manque : l’ordre par instant ne peut être établi"),
    "instante_duplicado": M("otra visita de la misma serie tiene el mismo instante ({fecha} {hora}): duplicado conflictivo",
                            "une autre visite de la même série a le même instant ({fecha} {hora}) : doublon conflictuel"),
    "foto_tipo_incorrecto": M("la foto «{foto}» no es de tipo «{tipo}»", "la photo « {foto} » n’est pas de type « {tipo} »"),
    "estado_sin_foto": M("estado {estado} sin ninguna foto: la visita no es revisable en segunda lectura",
                         "stade {estado} sans aucune photo : la visite n’est pas révisable en seconde lecture"),
    "visita_sin_turno": M("visita de origen «turno» que ningún turno referencia", "visite d’origine « turno » qu’aucun créneau ne référence"),
    "origen_incoherente": M("visita de origen «{origen}» enlazada al turno «{turno}»: las visitas sugeridas y espontáneas se analizan aparte",
                            "visite d’origine « {origen} » liée au créneau « {turno} » : les visites suggérées et spontanées sont analysées à part"),
    # ---- turns ----
    "orden_invalido": M("«orden_franja» = «{valor}» no es un entero positivo", "« orden_franja » = « {valor} » n’est pas un entier positif"),
    "turno_tras_cierre": M("turno posterior al cierre de la serie ({cierre})", "créneau postérieur à la clôture de la série ({cierre})"),
    "sv_con_visita": M("turno SV con la visita «{visita}»: un turno sin visita nunca genera una observación",
                       "créneau SV avec la visite « {visita} » : un créneau sans visite ne crée jamais d’observation"),
    "sv_sin_motivo": M("turno SV sin motivo", "créneau SV sans raison"),
    "motivo_sv_sin_sv": M("hay motivo de SV pero el resultado es «{resultado}»", "raison de SV présente alors que le résultat est « {resultado} »"),
    "pendiente_con_visita": M("turno pendiente con una visita enlazada", "créneau en attente avec une visite liée"),
    "visitado_sin_visita": M("turno visitado sin identificador de visita", "créneau visité sans identifiant de visite"),
    "visita_en_dos_turnos": M("la visita «{visita}» ya está enlazada al turno «{otro}»", "la visite « {visita} » est déjà liée au créneau « {otro} »"),
    "visita_de_otra_serie": M("la visita «{visita}» pertenece a la serie «{serie}»", "la visite « {visita} » appartient à la série « {serie} »"),
    # ---- photos ----
    "foto_no_enlazada": M("la visita «{visita}» no referencia esta foto como «{tipo}»", "la visite « {visita} » ne référence pas cette photo comme « {tipo} »"),
    # ---- second reading ----
    "lectura_sin_contexto": M("sin visitas.csv no puede comprobarse que quien lee no es quien observó",
                              "sans visitas.csv, impossible de vérifier que la personne qui lit n’est pas celle qui a observé"),
    "lectura_no_ciega": M("lectura no ciega («ciega» = «{valor}»): la segunda lectura oculta fecha, franja y primera clasificación",
                          "lecture non aveugle (« ciega » = « {valor} ») : la seconde lecture masque date, tranche et premier classement"),
    "lector_es_observador": M("lee quien observó la visita «{visita}»: la lectura no es independiente ni ciega",
                              "la personne qui lit a observé la visite « {visita} » : la lecture n’est ni indépendante ni aveugle"),
    "foto_con_metadatos": M("la foto «{foto}» conserva metadatos de cámara: no puede salir en un paquete de lectura ciega",
                            "la photo « {foto} » conserve des métadonnées d’appareil : elle ne peut sortir dans un paquet de lecture aveugle"),
    "ronda_repetida": M("la visita «{visita}» ya tiene una lectura de ronda {ronda}", "la visite « {visita} » a déjà une lecture de tour {ronda}"),
    "tercera_sin_segunda": M("tercera lectura de la visita «{visita}» sin segunda lectura", "troisième lecture de la visite « {visita} » sans seconde lecture"),
    "tercera_mismo_lector": M("la tercera lectura de la visita «{visita}» es de quien hizo la segunda",
                              "la troisième lecture de la visite « {visita} » est de la personne qui a fait la seconde"),
    # ---- predictions ----
    "prediccion_sin_contexto": M("sin series.csv y visitas.csv no puede comprobarse si una predicción se emitió tras el primer D",
                                 "sans series.csv et visitas.csv, impossible de vérifier si une prédiction a été émise après le premier D"),
    "emitida_invalida": M("«emitida» = «{valor}» no es un instante AAAA-MM-DDTHH:MM", "« emitida » = « {valor} » n’est pas un instant AAAA-MM-JJTHH:MM"),
    "d_predicho_invalido": M("«d_predicho» = «{valor}» no es una fecha AAAA-MM-DD", "« d_predicho » = « {valor} » n’est pas une date AAAA-MM-JJ"),
    "excluida_sin_motivo": M("predicción excluida sin motivo de exclusión", "prédiction exclue sans motif d’exclusion"),
    "valida_con_motivo": M("predicción marcada válida con un motivo de exclusión", "prédiction marquée valide avec un motif d’exclusion"),
    "prediccion_tardia_valida": M("marcada válida pero emitida ({emitida}) el día del primer D de su franja ({primer_d}) o después: "
                                  "una predicción tardía queda excluida y se cuenta como tal",
                                  "marquée valide mais émise ({emitida}) le jour du premier D de sa tranche ({primer_d}) ou après : "
                                  "une prédiction tardive est exclue et comptée comme telle"),
    "prediccion_sin_huella_valida": M("marcada válida sin huella SHA-256 de sus entradas: queda excluida",
                                      "marquée valide sans empreinte SHA-256 de ses entrées : elle est exclue"),
    "franja_sin_series": M("no hay series en {region} / {franja}: la predicción no puede compararse",
                           "aucune série dans {region} / {franja} : la prédiction ne peut être comparée"),
    # ---- satellite ----
    "nivel_no_l2a": M("nivel «{valor}»: solo se admite Sentinel-2 nivel 2A (L2A)", "niveau « {valor} » : seul Sentinel-2 niveau 2A (L2A) est admis"),
    "fraccion_invalida": M("«fraccion_despejada» = «{valor}» no es un número entre 0 y 1", "« fraccion_despejada » = « {valor} » n’est pas un nombre entre 0 et 1"),
    "valor_invalido": M("«valor_mediana» = «{valor}» no es un valor válido del índice", "« valor_mediana » = « {valor} » n’est pas une valeur valide de l’indice"),
    "mezcla_con_valor": M("rodal con mezcla de cubiertas y con valor: el contraste con satélite se retira",
                          "peuplement à couverts mélangés avec une valeur : la comparaison satellitaire est retirée"),
    "mezcla_sin_motivo": M("rodal con mezcla de cubiertas sin motivo de exclusión", "peuplement à couverts mélangés sans motif d’exclusion"),
    "excluida_con_valor": M("escena excluida que conserva un valor", "scène exclue qui conserve une valeur"),
    "hueco_sin_motivo": M("escena sin valor y sin motivo de exclusión: un hueco se declara, no se rellena",
                          "scène sans valeur et sans motif d’exclusion : une lacune se déclare, elle ne se comble pas"),
    "indice_sin_fijar": M("índice de satélite sin fijar: los valores son solo descriptivos y no se calcula ninguna fecha de rodal",
                          "indice satellitaire non fixé : les valeurs sont seulement descriptives et aucune date de peuplement n’est calculée"),
    # ---- given intervals ----
    "intervalo_incoherente": M("el tipo o la retención no concuerdan con los extremos de la fila",
                               "le type ou la retenue ne concordent pas avec les bornes de la ligne"),
    "intervalo_difiere": M("«{columna}» = «{dado}» no coincide con el recálculo («{calculado}»): los intervalos son derivados",
                           "« {columna} » = « {dado} » ne correspond pas au recalcul (« {calculado} ») : les intervalles sont dérivés"),
    "intervalo_ausente": M("la serie no aparece en el archivo de intervalos", "la série n’apparaît pas dans le fichier d’intervalles"),
}
