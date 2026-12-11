# Unidades de negocio regenerativas para AgRen (San Simón el Alto, Valle de Bravo)

Fecha: 2026-12-10. Compañero legible por máquina: `candidate-units.json` (mismo directorio).

## 0. Qué se leyó realmente (cobertura) y convenciones

**Ninguno de los dos PDF se pudo abrir con la herramienta de lectura de PDF** (RFB.pdf pesa 207 MB y excede el límite de 100 MB; el ebook falló porque falta `pdftoppm`). Se extrajo la capa de texto con `pypdf` (instalado en un directorio temporal, sin tocar el repo). Esto implica:

| Documento | Páginas | Qué se leyó | Qué NO se leyó |
|---|---|---|---|
| Ebook "Regenerative Agriculture" (2019), 766 pp. PDF | 766 con capa de texto (solo 2 vacías) | Índice completo; cap. 14 (broilers) pp. 322-330 y hoja de cálculo pp. 361-364; cap. 16 (huevos) pp. 385-393 y 403-407; cap. 20 (análisis comparativo) completo pp. 597-614; la hoja "Enterprise at a glance" de cada empresa (cerdos, broilers, pavos, gallinas, cordero, res, microlácteos, huerta, microgreens, hongos, silvopastura); agua de ganado p. 125; búsquedas por palabra clave en pastoreo, cerdos y educación | La mayor parte del texto corrido de los otros ~700 pp. (keyline, agroforestería, cercos, caso de estudio, finanzas cap. 22, etc.). No se leyó "página por página" todo el libro. |
| RFB "Ridgedale Farm Builds" (2021), 689 pp. PDF | 689; **215 sin texto** (planos CAD) | Índice; unos 70 pp. con texto: brooder, corral de broilers, dollies, roller pen, intro de matadero, egg mobile (listas de materiales y diseño), nidos, alojamiento invernal, egg packery, túneles, cobertizo | Pasos de construcción ilustrados (planos sin texto), silo, ahumador, yurta, sauna, baño seco, escaleras; no hay texto que leer en las páginas de planos. |

Convenciones:
- Citas del ebook: `E p.N` = número impreso; el PDF es N+20. RFB: `R p.N` = número impreso; PDF = N+29.
- El ebook usa **EUR** (hoja de broilers en SEK, 10 SEK = 1 EUR según el propio libro, R/E p.362) y precios de Suecia. **Todos los montos del libro son escala suiza/sueca**, no se convirtieron a MXN; cualquier conversión es estimación propia (usar tipo de cambio actual).
- Etiquetas de fuente: **[DOC p.X]** documento, **[WEB url]** investigación web, **[EST]** estimación propia (con base indicada).
- Varias gráficas del libro (cap. 20) pierden la asociación valor-etiqueta en la extracción de texto; esas cifras solo se usan donde la asociación es inequívoca.
- Inconsistencias del libro detectadas: (a) la hoja de cerdos (E p.303) lista gastos que suman 25,818 EUR, pero "running cost" = 18,131 EUR; (b) la hoja de broilers en SEK (E p.361-364) usa 3,078 aves/año y 70 días, mientras el resumen (E p.323) usa 3,150 aves y 6 lotes; (c) en hongos, "Investment" = 16,150 EUR pero "Investment NET" muestra 4,280 EUR (probable error tipográfico copiado de microgreens, E p.275 vs p.587).

## 1. Resumen de los documentos

### 1.1 Ebook (sistema Ridgedale, Suecia: ~clima frío, verano corto)

**Filosofía/sistema.** Granja diversificada de pequeña escala, manejo holístico, pastoreo planificado, aves móviles detrás de rumiantes, venta directa (REKO, suscripciones). El autor advierte que los datos son de un contexto concreto: tierra barata, pasto vecino gratis, mercado afluente (E p.598-601) y que las ventas/administración son medio tiempo de trabajo y **no están incluidas en las horas** (E p.601-602). "Vender es la mitad del trabajo" (E p.598). Recomienda 1-2 empresas que den flujo de caja y luego diversificar (E p.603), y gastar ≤40% del presupuesto en tierra (RFB PDF p.6, sin número impreso).

**Empresas (a escala del libro; ingresos/neto en EUR/año):**

| Empresa | Escala | Ingreso | Costo operativo | Neto | Horas/año | Capex | Pág. |
|---|---|---|---|---|---|---|---|
| Gallinas en egg mobiles | 1,200 gallinas, 3 móviles, lay rate 80%, 305,899 huevos A, 53,108 kg pellet | 108,423 | 51,605 | 56,818 | 1,645 | 11,800 | E p.385 |
| Broilers en corral | 3,150 aves, 6 lotes/año cada 3 semanas, 14 corrales de 75 aves en ~12 m², 2.23 kg faenado, 9.7 kg alimento/ave | 73,697 | 20,743 | 52,954 | 948 | 24,000 (15,000 es el matadero) | E p.323 |
| Pavos | 1,245 aves, 3 lotes de 400, 4.4 kg faenado | 79,431 | 26,406 | 53,025 | 556 | 17,180 | E p.367 |
| Cerdos de bosque | 4 cerdas+1 verraco, 54 engorda/año, ≥6 ha en potreros de 0.5 ha | 68,000 | 18,131 | 49,869 | 630 | 13,800 | E p.303 |
| Cordero | 280 ovejas + 12 machos, 500 corderos, 55 ha, ensilaje 318 t | 116,740 | 67,345 | 49,395 | 954 | 30,900 | E p.467 |
| Res | 42 vacas + 40 becerros + 40 de 1 año, 55 ha | 81,201 | 37,444 | 43,756 | 894 | 38,750 | E p.479 |
| Micro-lácteo | 15 vacas | 76,786 | 27,242 | 49,525 | 1,698 | 52,200 | E p.453 |
| Huerta no-dig | 200 camas 10x0.75 m (1,500 m²) + 350 m² túneles, 25 cultivos | 53,779 | 7,640 | 46,482 | 2,180 | 28,400 | E p.505 |
| Hongo ostra interior | 84 kg/semana, 3 contenedores | 55,070 | 10,707 | 44,363 | 2,175 | 16,150 (ver inconsistencia) | E p.275 |
| Microgreens | 28 m² invernadero, 24 charolas/semana | 62,480 | 12,584 | 49,896 | 722 | 4,280 | E p.587 |
| Silvopastura/frutales | 1.6-2.2 ha de carriles | 73,340 (a madurez) | 9,910 | 65,430 | 1,110 | 24,831 | E p.245 |

Comparativo cualitativo (E p.605-606): huerta, hongos y frutales dan el mayor porcentaje neto/ingreso (E p.611); los rumiantes dependen de tierra casi gratis y subsidios, que el autor no recomienda empezar comprando tierra cara (E p.599-600).

**Superficie mínima relativa (E p.607):** la gráfica lista 600,000; 550,000; 250,000; 140,000; 82,500; 60,000; 48,000; 24,664; 17,000; 2,405; 305; 75 y 40 m². Por texto de otras páginas se asocian con seguridad: broilers 2.5 ha (E p.323), pavos 2.5 ha mínimo (E p.367), cerdos 6 ha (E p.303), rumiantes 55 ha (E p.467, 479), silvopastura 1.6-2.2 ha (E p.245). Las demás asociaciones no son recuperables del texto.
**Agua anual (E p.613):** rango listado de 8.35 a 1,263 m³/año; no se puede asignar cada valor a su empresa con certeza.

**Prácticas clave de aves (más relevantes para AgRen):**
- Egg mobile: móvil cada 2.º día, paddock ~400 m² (carriles de silvopastura de 10-12 m), 2 mallas de 50 m por móvil, 400 gallinas por móvil (E p.385); piso de malla 40 mm/alambre 4 mm, <900 kg, <2,000 EUR a construir, ATV (E p.392-393; R p.209-211). Pollonas "point of lay" (16 sem.) a 7.50 EUR, se conservan 12 meses, se reemplazan a ~16 meses (E p.393). Después del ganado: la larva en el estiércol alcanza su pico a ~96 h y los escarabajos peloteros ya actuaron a las 56 h, por eso las gallinas entran tras el ganado (E p.389). Proteína 17-18% al inicio de postura y ~14% después (E p.405); 130 g/gallina/día en invierno (E p.406); mortalidad no cuantificada; alimento es el costo principal (E p.406). Huevo A 90% (E p.385). Huevos no se pueden lavar con líquido; nidos con mat de cojín (E p.393). Pérdida citada: >50 gallinas aplastadas por dejar cerrado el nido, ~3,000 EUR (E p.602).
- Densidades normativas de referencia: ≤9 gallinas/m² en caseta (E p.390); 0.2 m²/gallina en invierno interior (E p.390); nido 0.0125 m² por gallina; 150 mm de percha por gallina.
- Egg packery: guardar hasta 1 semana de huevos, 8-16 °C con aire acondicionado + Coolbot; 1,000 huevos revisados y empacados en <1 h; vida 28 días (R p.313-316). El A/C y Coolbot costaron 5 veces el resto del packery (R p.315).
- Broilers: brooder 10 m² por celda para 250 pollitos hasta 21 días, 0.02 m² por pollito al inicio y ~0.07 m² a 2 semanas (E p.330; R p.3); 32 °C los primeros 5 días bajando a 21 °C; una lámpara de 150 W por 50-80 pollitos (R p.4); salida a pasto a los 18-24 días (E p.330); mortalidad meta 1-3% con 5 visitas/día (E p.331); plan 10% y meta 3-5% (E p.323); corrales 4x3x0.6 m con 75 aves (~16 aves/m², pico 20.6 kg/m²), a 280 EUR/pieza nuevos (R p.15); movida diaria y 2 veces al día al final, 2 min por corral (R p.15, p.41); 56-70 días de sacrificio frente a 81 días en normas orgánicas (E p.328; R p.59); conversión <3:1 en pasto (E p.328). Una tormenta mató 40% de un corral por un corral mal orientado (R p.15). Variante roller pen de 1,000 aves en 256 m² con malla eléctrica, un operario mueve 1,000 aves en ~10 min (R p.59-60).
- Alimento: tener silo, no almacenar más de 3 meses; silos usados ahorraron 5,000 EUR el primer año (E p.406).
- Cerdos (E p.303): alimento diario 1.8-4.5 kg por cerda, 2.3 kg verraco; 54 engordas/año, 160 kg vivo, 100 kg canal; 62% es corte (E p.319). Los huevos grado C van a cerdos o se quedan en pasto (E p.385).
- Agua del ganado (E p.125): pollitos 4.5 L/día/100; adultas 0.2-0.3 L/día; pavos 0.5-0.8 L; borrego 4 L; cordero 1 L; cerdo 10-15 L; vaca lechera 70 L.
- Composta de mortalidad en IBC (E p.404): 50 °C por ≥5 días, relaciones C:N 25-40:1.
- Aves no se alimentan con insectos de animales de granja en la UE (E p.388), por lo que el libro **no** incluye larva de mosca soldado negra; es una restricción regulatoria europea, no una conclusión sobre México (sin verificar).
- Humano (E p.657-680): 80 h/semana al inicio (E p.604); 90% de los negocios pequeños fallan en 5 años (E p.597); un negocio nuevo exige consistentes horas extra.

### 1.2 RFB (manual de construcción de bajo costo, 2021)
Planos y listas de materiales para: brooder (R p.1), corral ligero de broilers 4x3x0.6 m (R p.11), dolly (R p.39, p.51), roller pen (R p.57), silo (R p.77), matadero de bajo costo (R p.95), ahumador (R p.135), pavo "Gobblygo" (R p.195), egg mobile Ridgedale (R p.207), nidos rodantes (R p.265), alojamiento invernal en túnel para 700-800 gallinas = 2 móviles (R p.291, p.295), egg packery (R p.313), cobertizo (R p.323), invernadero nursery (R p.363), compostaje de huerta (R p.401), túneles oruga de 4.26 m de ancho para 4 camas de 75 cm con senderos de 30 cm (R p.423-424), cortavientos, estación de lavado/empaque (R p.471), yurta, sauna móvil, baño seco, escaleras. Puntos cuantitativos útiles: pen nuevo ~280 EUR (R p.15); egg mobile <2,000 EUR y <900 kg (E p.392); materiales de madera descartada ahorraron ~40,000 EUR (R p.7); cuota de ahorro: silo casero 200 EUR por 10 m³ (E p.406); permisos: el matadero "depende de protocolos y relación con la autoridad" (R p.97). Los planos CAD sin texto (215 pp.) no se pudieron leer; solo se sabe su título por el índice (RFB PDF p.28).

## 2. Clima de Valle de Bravo / San Simón el Alto (investigación web)

**Advertencia de calidad:** no se encontró una serie oficial del SMN para San Simón el Alto. Las fuentes web difieren mucho; se muestran ambas. Usar con precaución y confirmar con una estación propia (termómetro mín/máx y pluviómetro) durante el primer año.

- **Altitud:** cabecera de Valle de Bravo 1,825-1,830 m s.n.m. [WEB https://es.wikipedia.org/wiki/Valle_de_Bravo ; https://secampo.edomex.gob.mx/sites/secampo.edomex.gob.mx/files/files/Produccion_Campo/110ValBra.pdf]. Municipio entre 1,300 y 2,900 m según INEGI (dato de resumen de búsqueda; el PDF de INEGI https://www.inegi.org.mx/contenidos/app/mexicocifras/datos_geograficos/15/15077.pdf no se pudo leer, está cifrado). **La altitud de San Simón el Alto no se encontró**; es zona serrana más alta que la cabecera; no asumir 1,830 m.
- **Clima:** templado subhúmedo, Cwb de Köppen, media anual 18 °C [WEB Wikipedia y SEDAGRO arriba].
- **Dos tablas de normales (de Wikipedia, que cita dos fuentes distintas):**

| Mes | Temp. media A (°C) | Mín. media A | Lluvia A (mm) | Media B (°C) | Mín. media B | Lluvia B (mm) |
|---|---|---|---|---|---|---|
| Ene | 11 | -2 | 9 | 14.7 | 5.3 | 17 |
| Feb | 10 | 0 | 8 | 15.8 | 5.7 | 4 |
| Mar | 13 | 9 | 2 | 17.6 | 7.2 | 2 |
| Abr | 15 | 11 | 20 | 19.6 | 9.4 | 8 |
| May | 16 | 13 | 34 | 20.6 | 11.8 | 46 |
| Jun | 16 | 13 | 56 | 19.9 | 13.3 | 171 |
| Jul | 14 | 12 | 87 | 18.2 | 12.4 | 222 |
| Ago | 16 | 10 | 100 | 18.0 | 12.3 | 216 |
| Sep | 18 | 10 | 110 | 18.0 | 12.2 | 183 |
| Oct | 16 | 8 | 100 | 17.4 | 10.6 | 85 |
| Nov | 15 | 5 | 12 | 16.6 | 8.2 | 15 |
| Dic | 14 | 3 | 10 | 15.1 | 6.3 | 3 |
| Año | 15 | 10 | 550 | 17.6 | 9.6 | 972 |

  Fuente: https://es.wikipedia.org/wiki/Valle_de_Bravo (Tabla A: fuente de 2005; Tabla B: Weatherbase). Otras fuentes: ~1,059 mm/año con julio el más lluvioso (208 mm) y marzo el más seco (10 mm), y 1,691 mm/año en ERA5-Land [WEB https://www.wfy24.com/en/climate/valle-de-bravo-mx273608461 y resultados de búsqueda; no se pudo abrir, solo extracto de buscador]. Wikipedia indica 900-1,300 mm/año en texto. **Rango de lluvia anual plausible: 550-1,700 mm; el patrón sí es consistente.**
- **Temporada de lluvias:** junio a septiembre/octubre; pico julio-septiembre; secas de noviembre a abril/mayo; marzo es el mes más seco en todas las fuentes.
- **Heladas:** la regla de la granja (diciembre-febrero) es coherente. La Tabla A da mínimas absolutas de -5 °C (ene), -3 (dic), -2 (feb); la Tabla B, ~0-1 °C. Un pronóstico del SMN/prensa para enero 2026 prevé heladas con -5 a 0 °C en zonas altas del Estado de México, entre ellas Valle de Bravo [WEB https://www.posta.com.mx/edomex/clima-edomex-16-de-enero-alerta-por-heladas-y-lluvias/vl2151742]. Número de días con helada: **no encontrado**.
- **Humedad relativa:** **no se obtuvo una fuente fiable**. Cualitativo: la estación lluviosa (jun-oct) es de alta humedad, coherente con la regla de la granja de no recibir pollonas en jul-oct. Lo cual queda **[EST]**.
- **Pastos y forrajes:** Producción agrícola municipal (SEDAGRO, año agrícola 2022): avena forrajera verde de temporal en primavera-verano 450 ha con rendimiento 20.7 t/ha; con riego en otoño-invierno 380 ha, 20.6 t/ha; ebo/veza (Vicia) 40 ha, 18.1 t/ha; "pastos y praderas" solo 5 ha con 10.5 t/ha; maíz, aguacate, chícharo, papa, haba, fresa, arándano, zarzamora, frambuesa y guayaba [WEB https://secampo.edomex.gob.mx/sites/secampo.edomex.gob.mx/files/files/Produccion_Campo/110ValBra.pdf]. Para praderas templadas del centro de México la literatura apunta a kikuyo (Cenchrus clandestinus), ryegrass perenne, festuca alta, pasto ovillo y trébol blanco; en Texcoco la mezcla 10:20:70 (trébol blanco:ovillo:ryegrass perenne) fue la mejor [WEB https://www.revista.ccba.uady.mx/ojs/index.php/TSA/article/download/4621/2102 y resultados de búsqueda; no específico de Valle de Bravo]. **No se encontró un inventario de especies de pastura de San Simón; hacer un censo de especies propio.**

## 3. Comparación: qué transfiere, qué se adapta y qué no encaja (2 ha, 6 años de renta)

Clima: Suecia (verano corto de ~7 meses sin helada, invierno largo) frente a Valle de Bravo (sin invierno largo; estación de lluvias intensa jun-oct; heladas ligeras dic-feb; secas nov-may). Las diferencias cambian el cuello de botella: en Suecia es el **invierno** (túnel de invernada para gallinas, encierro del brooder); aquí es la **humedad del verano** (enfermedad, coccidiosis, pastos encharcados) y la **seca** (agua y crecimiento de pasto de nov a may).

| Práctica/empresa del libro | Transfiere | Adaptar | No encaja |
|---|---|---|---|
| Egg mobile, mallas eléctricas, nidos rodantes | Sí, es lo que AgRen ya hace (3 móviles x 400) | Sin invernada: no se necesita túnel (R p.295). Ventilación y techo para lluvia intensa; rotación más lenta en seca | Cumplimiento sanitario mexicano (SENASICA, municipal) sin investigar |
| Rotación tras rumiantes (larvas en 96 h) | Sí; 3 borregos dan poco estiércol | Tiempo de ciclo de larvas depende de temperatura: calibrar medición propia | Con 3 ovejas el efecto es mínimo |
| Pasto de recuperación (movimiento cada 2 días, 400 m²) | Sí | **3 móviles x 400 m² cada 2 días = 600 m²/día; sobre 2 ha de pasto sería un retorno cada ~33 días [EST].** Demasiado corto en seca, riesgo de sobrecarga de N y de quemar el pasto | Cuatro móviles en 2 ha no es viable sin aumentar superficie |
| Broilers en corral de 12 m² | Sí | Ascitis a altitud (regla propia). Densidad 50 aves/corral (menos que 75). Ciclos sin pollitos ago-sep. Sombra y agua en calor | El roller pen de 1,000 aves no se justifica a 450 aves/ciclo |
| Matadero propio (15,000 EUR) | Sí como idea | Regla mexicana distinta (rastro TIF o autorización municipal) **sin investigar** | |
| Cerdos de bosque (6 ha) | No directamente | AgRen alimenta cerdos con desperdicios; el libro es otra cosa (grano + bosque) | 6 ha > toda la granja |
| Cordero/res/lácteo | Solo como servicio ecosistémico | 3 ovejas delante de los broilers es consistente con "pastoreo ligero + aves" | 55 ha para ingresos; no encaja en 2 ha |
| Huerta no-dig con túneles | Sí, y de lo más rentable por m² [DOC E p.611] | El libro asume 7 meses de producción (última helada 28 may, primera 12 sep, E p.505). Aquí la ventana es más larga (riego dic-feb en cama cubierta) y la plaga/humedad jul-oct pesa. Riego es limitante: -35% en año de sequía con riego limitado (E p.603) | Los túneles de invierno del libro (frío intenso) son más robustos de lo necesario |
| Compostaje en caliente y de mortalidad | Sí | Disponibilidad local de avena paja y estiércol; sin necesidad de turba | |
| Hongos ostra interior | Sí: clima fresco húmedo ayuda; paja de avena local | Control de temperatura/ventilación, mano de obra alta (2,175 h) | Mercado de ostra sin investigar |
| Microgreens | Sí si hay restaurantes | Demanda turística de Valle de Bravo [EST] | Sin cliente probado |
| Silvopastura/frutales | Parcial | Zona produce aguacate y berries [WEB SEDAGRO] | **Con renta a 6 años y retorno de 3-5 años no es buena apuesta**, salvo berries de ciclo corto en carriles |
| Pavos | Parcial | Demanda navideña en México (pavo en diciembre) [EST], pero regla de pollitos ago-sep obliga a poner el lote en oct | |
| Larva de mosca soldado (BSF) | No en el libro (prohibida en UE, E p.388) | Reduce 15% del alimento según la granja; validar regulación mexicana y que no aumente el riesgo sanitario | |
| Ventas: REKO, suscripciones, entrega en 40 min | Sí, esencial; AgRen ya vende 70% por membresía | Reforzar logística | |
| Planos RFB (corrales, packery, silo, caterpillar) | Sí, se pueden replicar con madera local | Cargas de nieve no aplican; sí viento y lluvia | |

## 4. Unidades de negocio (detalle en `candidate-units.json`)

Convenciones numéricas: la hoja del libro está en EUR a escala Ridgedale; las cifras de AgRen en MXN solo las dio la granja (huevos $8 / $5, pollo $140/kg). Precios de insumos mexicanos son **[EST]** a verificar con cotización.

Precios usados para estimar [EST]: promedio de huevo = 0.7 x 8 + 0.3 x 5 = **$7.10 MXN/huevo** (si el reparto se mantiene).

### 4.1 Gallinas en egg mobile (existente) — confianza media
- Productos: huevo; gallina de desecho; gallinaza/compost.
- Estacionalidad: [EST] todo el año, ligera baja dic-feb por frío y luz; los reemplazos solo nov-jun (regla de granja).
- Variables [DOC E p.385, 1,200 gallinas]: pollonas 9,000 EUR; alimento 33,989 EUR (53,108 kg = 44 kg/gallina/año); conchilla 335; cartones 1,529; cama invernal 1,095; verduras 991. Fijos: publicidad 4,000; inspecciones 210; electricidad 456.
- Capex [DOC E p.385]: 11,800 EUR (3 móviles 6,000; packery 1,800; 8 mallas 1,280; 4 electrificadores 1,120; mangueras 800; plomería 200; cajas 600).
- Recursos: tierra ~19,200 m² [EST: 3 x 400 m² x (30 d de descanso / 2 d + 1)] que coincide con casi toda la granja; mano de obra 31.6 h/semana [DOC E p.385: 1,645 h/año]; agua 240-360 L/día [DOC E p.125 x 1,200 gallinas].
- Ingreso [EST]: 305,899 huevos x $7.10 ≈ $2.17 M MXN/año (si AgRen iguala el rendimiento de 255 huevos/gallina/año del libro; la granja podría estar por debajo).
- Alimento [EST]: 53,108 kg x ~$10/kg ≈ $530 mil MXN/año; con BSF −15% ≈ 450 mil (precio de alimento es supuesto, sin cotización).
- Vínculos: estiércol → pasto/camas; larvas BSF → alimento; huevo C → cerdos; gallina de desecho → venta.
- Riesgos: humedad/enfermedad jul-oct; depredadores (aéreos); aplastamiento por nido cerrado (E p.602); precio del alimento; mortalidad 1%/mes; regulación sanitaria; saturación de la membresía.

### 4.2 Broilers en corral (existente) — confianza media
- Productos: pollo entero; menudencias; pollinaza.
- Estacionalidad [EST derivada de las reglas de la granja]: sin pollitos ago-sep → sin ventas oct-nov; ventas más débiles feb-abr por lotes de dic-ene (helada/ascitis).
- Costos [DOC E p.323, 3,150 aves]: pollitos 2,050 EUR; arrancador 8,240; grano 4,660; bolsas 563; inspecciones 340; publicidad 4,000; electricidad 204. Alimento por ave: 3.9 kg + 5.8 kg = 9.7 kg [DOC E p.323] para 2.23 kg faenado, es decir ~4.3 kg de alimento por kg de canal.
- Capex [DOC E p.323]: 24,000 EUR (matadero 15,000; 14 corrales 3,920; brooder 1,400; etc.). Para 9 corrales de la granja: 9 x ~280 EUR [DOC R p.15] ≈ 2,520 EUR.
- Recursos: tierra ~6,500 m² en rotación [EST: 9 corrales x 12 m² x 60 d de descanso], 2.5 ha en el libro sin repetir terreno [DOC E p.323]; mano de obra ~16 h/semana [EST escalando 948 h/3,150 aves a ~2,700 aves/año]; agua ~100 L/día [EST sobre 450 aves en pasto].
- Producción [EST]: 9 corrales x 50 aves en ciclos de 8 semanas ≈ 2,600-2,900 aves/año si no hay vacío, mortalidad 5% → ~2,500-2,750 vendidas; x 2.2 kg x $140 ≈ $770-850 mil MXN/año. Margen real depende del costo del alimento.
- Observación: $140/kg MXN equivale a unos 7 EUR/kg a 20 MXN/EUR [EST], por debajo de los 12 EUR/kg del libro (E p.323): la rentabilidad de AgRen debe calcularse con insumos locales, no con el neto del libro.
- Vínculos: tras ovejas; pollinaza → camas; cabezas/vísceras → BSF/cerdos.
- Riesgos: ascitis a altitud; tormenta/viento con corral mal orientado (R p.15); calor y humedad; precio del pollito; mercado; cuello de botella del matadero.

### 4.3 Cerdos alimentados con residuos (existente) — confianza baja
- Libro: 54 engordas/año, 630 h/año, 13,800 EUR de capex, alimento 12,554 EUR y 1,255 EUR de reproductores [DOC E p.303]; datos internamente inconsistentes. AgRen no usa grano pleno ni 6 ha, por lo que **no se transfiere ningún número de rendimiento**; falta información de número de cabezas.
- Agua 10-15 L/cerdo/día [DOC E p.125]. Riesgos: sanitarios, olores, normativa de residuos como alimento (sin investigar), peste porcina.

### 4.4 Ovejas (3 cabezas) — confianza baja
- Función de servicio (pastoreo antes de las aves). Libro a 292 cabezas: 954 h/año, 1,880 m²/cabeza [EST 55 ha/292] y 203-235 EUR de ingreso bruto por cordero [DOC E p.467]. No escala linealmente a 3 cabezas.
- Agua 4 L/cabeza/día [DOC E p.125].

### 4.5 Huerta y invernadero (existente, sin ingreso proyectado) — confianza media-baja
- Libro: 1,500 m² camas + 350 m² túneles; ingreso 53,779 EUR; costos 7,640 EUR (semillas 1,500; sustrato 940; composta 3,000; electricidad 480; empaque 220; reposición 1,500) [DOC E p.505]; 2,180 h/año; capex 28,400 EUR (túneles 8,000; túnel oruga 6,500; estanque 6,000; herramientas 2,500; enfriador 1,500...). Composta 45 m³/año.
- Estacionalidad [EST]: crecimiento principal jun-oct con lluvia; dic-feb protegido por helada ligera; con riego se puede producir todo el año (cultivos de otoño-invierno bajo riego son comunes en el municipio: chícharo, haba, papa, fresa) [WEB SEDAGRO].
- Agua: sin cifra del libro utilizable; [EST] ~3-5 L/m²/día en seca para 1,850 m² ≈ 5,500-9,000 L/día.
- Riesgos: sequía (-35% en el libro, E p.603), plagas por humedad, mano de obra (la más intensiva por ingreso).

### 4.6 Planta de larva de mosca soldado (BSF) (existente) — confianza baja
- Reduce 15% del alimento de gallinas (dato de la granja): ~8,000 kg/año en un flujo de 53,108 kg [EST]. El libro no da cifras (prohibido en la UE, E p.388). Capex, costo de sustrato, mano de obra y agua: **sin fuente**. Riesgo regulatorio y sanitario en México sin investigar.

### 4.7 Caja de hortalizas para miembros (candidata) — confianza baja
- El libro vende cajas CSA con participaciones de entre 300 y 590 EUR por temporada (asignación exacta de precios incierta) y una "wonky box" [DOC E p.505]; también advierte que se pasó de CSA a REKO (E p.602). Para AgRen: mismo canal de membresía de huevos. Depende de la huerta; costos adicionales de empaque y reparto sin cifra.

### 4.8 Agroturismo y talleres (candidata) — confianza baja
- Libro: los recorridos desde el primer año funcionaron bien (E p.388) y hay programas de pasantía (E p.672-676) pero **sin cifras de ingreso**. Valle de Bravo tiene turismo fuerte [EST, no verificado en esta investigación]. Requiere infraestructura (baños, alojamiento: E p.675) y tiempo del operador.

### 4.9 Composta y frass (candidata) — confianza baja
- Libro: huerta usa 45 m³/año (E p.505); la cama profunda de gallinas y ganado se composta para mulch (E p.403); composta de mortalidad en IBC (E p.404). **Sin precios de venta** de composta o frass en ninguna fuente consultada; no investigado el mercado mexicano.

### 4.10 Gallinas de desecho faenadas (candidata) — confianza media-baja
- Libro: la gallina de desecho pesa menos de la mitad de un broiler (E p.405), se vende viva a 7.50 EUR (E p.385) y sirve para guisos y caldo; el proceso es el mismo que en broilers, pero con yema frágil; tiene mercado limitado entre jóvenes (E p.405).
- AgRen [EST]: 1,200 gallinas con 1%/mes de mortalidad → ~1,070 salen vivas/año, ~1,000-1,100 kg de canal si ~1 kg/ave. Requiere el matadero de broilers (capex compartido).

### 4.11 Cuarto egg mobile (candidata) — confianza media-baja
- Se escala 1/3 del libro: +400 gallinas, ~17,700 kg de alimento/año, ~102,000 huevos/año [EST] ≈ $720 mil MXN de ingreso bruto a $7.10; mano de obra ~10 h/semana; capex del móvil <2,000 EUR [DOC E p.392] más 2 mallas y electrificador (~600 EUR [EST de E p.385: 1,280/8 x 2 + 1,120/4]).
- **Restricción dura: pasto.** Ver sección 3; con 4 móviles el retorno bajaría de ~33 a ~25 días [EST]. La demanda (¿la membresía absorbe 25% más huevos?) no está verificada.

### 4.12 Replicar módulos en terreno rentado con opción a compra (candidata) — confianza baja
- El libro recomienda broilers como "empresa puerta de entrada": rentable en pequeño, bajo capex, infraestructura móvil, apta para tierra rentada (E p.325) y "apilada" detrás de otro agricultor (E p.598). Cada módulo = 1 egg mobile (~2,000-2,600 EUR) o 9 corrales (~2,500 EUR). Rentas, aprobaciones y supervisión: sin datos.

### 4.13 Hongos ostra (candidata) — confianza baja
- Libro: 55,070 EUR de ingreso, 84 kg/semana, 14.90 EUR/kg promedio (40% privado a 25, 60% mayorista a 11), 2,175 h/año, capex 16,150 EUR [DOC E p.275]. Alta intensidad de mano de obra (~42 h/semana). Sustrato: paja (avena disponible localmente) [WEB SEDAGRO]. Mercado mexicano no investigado.

### 4.14 Microgreens (candidata) — confianza baja
- 62,480 EUR, 722 h/año, capex 4,280 EUR, 28 m², mayorista 28 EUR/kg, merma 15% [DOC E p.587]. El autor lo considera línea lateral que no escalaría en su mercado (E p.599). Hojas usadas como alimento de gallinas (E p.406).

### 4.15 Pavos (candidata) — confianza baja
- 79,431 EUR, 556 h, capex 17,180 EUR (matadero 11,000), 1,245 aves/verano, 14.50 EUR/kg [DOC E p.367]. Estacionalidad de Navidad [EST]. Conflicto con la regla de no recibir pollitos ago-sep.

### 4.16 Silvopastura/berries (candidata, mal ajuste) — confianza baja
- 24,831 EUR de capex, 1,110 h, ingreso a madurez 73,340 EUR [DOC E p.245] pero con varios años de espera y 6 años de contrato de renta: poco defendible. Berries (arándano, zarzamora, frambuesa, fresa) ya son cultivos del municipio [WEB SEDAGRO].

**No se incluyen:** cordero/res/lácteo/ternera (55 ha, E p.467-479), cerdos de bosque (6 ha), vivero de árboles.

## 5. Ranking de oportunidades (impacto probable vs. esfuerzo para esta granja) [EST]

Escala 1-5; impacto = efecto en margen anual o en resiliencia; esfuerzo = capital + tiempo + riesgo regulatorio.

| # | Oportunidad | Impacto | Esfuerzo | Comentario |
|---|---|---|---|---|
| 1 | Reducir costo de alimento (BSF + compra a granel + silo, E p.406) | 5 | 2 | Alimento ≈ 65% del costo de huevo (E p.385); 15% de BSF ya es la mayor palanca. Validar normativa |
| 2 | Gallinas de desecho faenadas | 2 | 2 | Usa el matadero existente; mercado limitado |
| 3 | Caja de hortalizas para miembros | 3 | 3 | Usa el canal de membresía; la huerta ya existe |
| 4 | Composta (y frass) para la huerta y venta | 2 | 2 | Cierra ciclos internos; venta sin precio de referencia |
| 5 | Cuarto egg mobile | 4 | 3 | Capex bajo, pero 2 ha ya están saturadas y se necesita más pasto o demanda |
| 6 | Agroturismo y talleres | 3 | 4 | Posible, pero exige infraestructura y mucho tiempo; sin cifras |
| 7 | Hongos ostra | 3 | 4 | 2,175 h/año y capex ~16,000 EUR; mercado no validado |
| 8 | Pavos de Navidad | 2 | 3 | Estacional; conflicto con reglas de pollitos |
| 9 | Replicar módulos en tierra rentada | 5 | 5 | Escala el negocio sin comprar tierra, pero demanda control de calidad, capital y gestión |
| 10 | Microgreens | 2 | 3 | Bajo capex; necesita restaurantes |
| 11 | Silvopastura/berries | 2 | 5 | Mal ajuste a 6 años de renta |

## 6. Vacíos y siguientes pasos
1. Regulación mexicana (SENASICA, municipal, rastro/TIF) para huevo, matadero propio, larva BSF y composta: **no investigada**.
2. Altitud, días de helada, humedad relativa y precipitación mensual propias de San Simón el Alto: **no encontrados**; instalar estación propia.
3. Precios locales de alimento, pollitos, pollonas y empaques: pedir cotizaciones (las cifras en MXN de insumos aquí son supuestos).
4. Censo de especies de pastura y rendimiento de materia seca propio (el libro enseña un método con cuadrante de 50x50 cm, E p.428).
5. Reabrir los PDF con una herramienta que renderice páginas para leer los planos y las gráficas del cap. 20.
