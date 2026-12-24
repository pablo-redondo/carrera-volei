/* ============================================================
   EVENTOS — las situaciones de cada temporada
   Solo datos. Cada evento:
     id        único; el motor lo recuerda para no repetirlo.
     titulo    rótulo de la pantalla (opcional).
     si(j)     condición para que pueda salir (opcional).
     unaVez    no vuelve a salir en toda la carrera (opcional).
     texto(j)  la situación.
     opciones  [{ texto, pide?, resultados }]
   `pide` bloquea la opción hasta tener ese atributo, dinero, etc.
   Un resultado puede llevar `siembra: { id, en: [min, max] }`: la decisión
   vuelve dentro de esas temporadas como un evento de CONSECUENCIAS.
   ============================================================ */
import { EVENTOS_PRETEMPORADA as PRE_BASE, EVENTOS_TEMPORADA as TEMP_BASE } from "./data.js";

const res = (signo) => (prob, efecto, texto, siembra) => ({ signo, prob, efecto, texto, ...(siembra && { siembra }) });
const bien = res("bien"), mal = res("mal"), nada = res("neutro");
const op = (texto, ...resultados) => ({ texto, resultados });
const opPide = (pide, texto, ...resultados) => ({ texto, pide, resultados });
const tras = (id, min, max = min) => ({ id, en: [min, max] });

const fuera = (j) => j.club.paisId !== j.paisId;
const libero = (j) => j.posicionId === "libero";

/* ---------------- Pretemporada ---------------- */
const NUEVOS_PRETEMPORADA = [
  { id: "vecino", titulo: "Verano", unaVez: true, si: (j) => j.edad <= 21,
    texto: () => "Un chaval de tu barrio te espera cada tarde en la puerta del pabellón. Quiere que le enseñes a jugar.",
    opciones: [
      op("Entrenar con él todo el verano",
        bien(100, { liderazgo: 2, fisico: -1 }, "Acaba el verano sacando de arriba. Te promete que algún día jugará contigo.", tras("vecino", 7, 10))),
      op("Regalarle un balón y desearle suerte",
        nada(100, { moral: 1 }, "Se va botándolo calle abajo. Tú vuelves a lo tuyo.")),
    ] },
  { id: "estudios", titulo: "Tu futuro", unaVez: true, si: (j) => j.edad <= 20,
    texto: () => "Tu familia insiste: con una carrera a distancia tendrías algo a lo que agarrarte cuando se acabe el voleibol.",
    opciones: [
      op("Matricularte",
        bien(70, { moral: 1, fisico: -1 }, "Estudias en autobuses y hoteles. Cuesta, pero avanzas.", tras("titulo", 5, 6)),
        mal(30, { moral: -3 }, "Suspendes casi todo entre viaje y viaje, y lo acabas dejando.")),
      op("Jugártelo todo al voleibol",
        bien(100, { fisico: 2 }, "Ni plan B ni excusas. Las horas que te ahorras van al gimnasio.")),
    ] },
  { id: "gimnasio_barrio", titulo: "Negocios", unaVez: true, si: (j) => j.dinero >= 25000 && j.edad <= 31,
    texto: () => "Una amistad de toda la vida abre un gimnasio y busca socios. «Con 20.000 € eres la mitad del negocio».",
    opciones: [
      op("Poner los 20.000 €",
        nada(100, { dinero: -20000 }, "Firmáis en una servilleta. Ahora toca esperar.", tras("gimnasio", 3, 5))),
      op("Poner solo 5.000 €, por si acaso",
        nada(100, { dinero: -5000 }, "Te hace un hueco en el negocio y una placa con tu nombre en la entrada.", tras("gimnasio_mini", 3, 5))),
      op("Decir que no",
        nada(100, { moral: -1 }, "Lo entiende. O eso dice.")),
    ] },
  { id: "saque_nuevo", titulo: "Laboratorio", si: (j) => !libero(j),
    texto: () => "Llevas semanas probando un saque flotante rarísimo. En el vestuario ya le han puesto nombre, y no es bonito.",
    opciones: [
      op("Estrenarlo en liga",
        bien(45, { saque: 5, reputacion: 2 }, "La bola hace una curva imposible. Nadie se ríe ya."),
        mal(55, { saque: -2, moral: -2 }, "Primer partido: tres a la grada y uno al banquillo propio.")),
      op("Guardarlo y pulirlo en secreto",
        bien(100, { saque: 2 }, "Sigues puliéndolo cuando se apagan las luces. Llegará su momento.")),
    ] },
  { id: "playa", titulo: "Verano",
    texto: () => "Te invitan a un circuito de vóley playa: sol, música y tres torneos en tres semanas.",
    opciones: [
      op("Jugar los tres torneos",
        bien(55, { defensa: 2, recepcion: 2, moral: 3, dinero: 2500 }, "En la arena se aprende a llegar a todo. Vuelves con otro físico y mejor humor."),
        mal(45, { fisico: -3, riesgoLesion: 6 }, "Arena, calor y cero descanso: empiezas la pretemporada en la camilla.")),
      op("Ir solo a uno",
        bien(100, { moral: 2, defensa: 1 }, "Un fin de semana perfecto y las piernas intactas.")),
    ] },
  { id: "entrenador_nuevo", titulo: "Vestuario",
    texto: () => "Llega un cuerpo técnico nuevo con una pizarra enorme y te propone cambiar de arriba abajo tu técnica.",
    opciones: [
      op("Empezar de cero",
        bien(60, { colocacion: 3, recepcion: 3, ataque: 1 }, "Un mes horrible y, de repente, todo encaja."),
        mal(40, { ataque: -2, moral: -3 }, "Ya no sabes jugar como antes, ni tampoco como quieren.")),
      op("Aceptar solo algunos consejos",
        nada(100, { recepcion: 1 }, "Te quedas con lo que te sirve y olvidas la pizarra.")),
      opPide({ liderazgo: 45 }, "Proponer tú el sistema",
        bien(65, { liderazgo: 4, reputacion: 3 }, "Se queda mirando tu dibujo. «Vamos a probarlo». Funciona."),
        mal(35, { moral: -3 }, "«La pizarra la llevo yo». Silencio en la sala.")),
    ] },
  { id: "representante", titulo: "Contratos", si: (j) => j.reputacion >= 25,
    texto: () => "Una agencia grande te promete el doble de sueldo. Tendrías que dejar a quien te lleva desde juveniles.",
    opciones: [
      op("Firmar con la agencia",
        bien(55, { dinero: 9000, reputacion: 5 }, "En una semana sales en dos portadas y firmas un contrato publicitario."),
        mal(45, { dinero: -6000, moral: -3 }, "Eres un número más, el 214 de su lista. Las comisiones, eso sí, llegan puntuales.")),
      op("Seguir con quien confió en ti",
        bien(100, { moral: 4, liderazgo: 1 }, "Al colgar notas que le tiembla la voz. No se le va a olvidar.", tras("lealtad", 3, 5))),
    ] },
  { id: "idioma", titulo: "Lejos de casa", si: fuera,
    texto: () => "Tercera semana lejos de casa y, en el vestuario, solo entiendes las risas.",
    opciones: [
      op("Clases de idioma cada noche",
        bien(100, { liderazgo: 3, fisico: -1 }, "Tu primer chiste en su idioma es malísimo. Se ríen igual.")),
      op("Que hable el balón",
        bien(50, { ataque: 1, moral: 1 }, "En la pista os entendéis sin palabras."),
        mal(50, { moral: -4 }, "Los días libres se hacen larguísimos.")),
    ] },
  { id: "documental", titulo: "Cámaras", unaVez: true, si: (j) => j.reputacion >= 45,
    texto: () => "Una plataforma quiere grabar un documental sobre tu temporada. Cámaras en casa, en el coche y en el vestuario.",
    opciones: [
      op("Dejarles entrar en todo",
        bien(50, { dinero: 25000, reputacion: 8 }, "Es un éxito. Te paran por la calle para hablarte de tu perro."),
        mal(50, { dinero: 25000, moral: -5, liderazgo: -3 }, "Sale una bronca que nadie debía ver. El vestuario te mira distinto.")),
      op("Solo entrenamientos y partidos",
        bien(100, { dinero: 8000, reputacion: 3 }, "Un documental correcto, sin dramas. Tu familia lo ve cuatro veces.")),
      op("Ni hablar",
        nada(100, { moral: 1 }, "Cierras la puerta. Fuera se oye guardar un trípode.")),
    ] },
  { id: "dorsal", titulo: "Vestuario", si: (j) => j.historialClubes.length >= 2,
    texto: (j) => `La leyenda del club llevó el ${j.dorsal} durante quince años. Hay quien piensa que no deberías ponértelo.`,
    opciones: [
      op("Llamarle y pedirle permiso",
        bien(80, { reputacion: 4, moral: 2 }, "«Póntelo, y súdalo». Viene a verte al primer partido."),
        nada(20, { moral: -1 }, "No contesta. Te lo pones igual, con un poco de miedo.")),
      op("Es tu número y punto",
        bien(45, { reputacion: 3, ataque: 1 }, "Cuatro partidos inmensos y ya nadie discute nada."),
        mal(55, { reputacion: -3, moral: -2 }, "Primer fallo, primera pancarta.")),
    ] },
  { id: "padel", titulo: "Verano", si: (j) => j.edad >= 24,
    texto: () => "Tu grupo de siempre monta un torneo de pádel. Tu contrato prohíbe los «deportes de riesgo».",
    opciones: [
      op("Es solo pádel, ¿qué puede pasar?",
        bien(65, { moral: 5 }, "Campeones del barrio. El trofeo es una sartén."),
        mal(35, { riesgoLesion: 9, moral: -2 }, "Un crujido en el tobillo. Al club le dices que fue en la ducha.")),
      op("Ir a animar",
        bien(100, { moral: 2 }, "Gritas más que nadie. Te expulsan del banquillo.")),
    ] },
  { id: "piso", titulo: "Vida", unaVez: true, si: (j) => j.dinero >= 60000,
    texto: () => "Tus padres llevan toda la vida de alquiler. Podrías comprarles el piso con lo que tienes ahorrado.",
    opciones: [
      opPide({ dinero: 60000 }, "Comprárselo",
        bien(100, { dinero: -50000, moral: 12, liderazgo: 2 }, "Tu madre no dice nada. Se queda un rato sentada en la cocina vacía.")),
      op("Esperar un par de años",
        nada(100, {}, "Ya habrá tiempo. Lo apuntas en una nota del móvil.")),
    ] },
  { id: "cuerpo", titulo: "Fisioterapia", si: (j) => j.edad >= 29,
    texto: () => "Las rodillas ya suenan al bajar escaleras. El fisio pone dos caminos encima de la mesa.",
    opciones: [
      op("Cambiar la forma de entrenar",
        bien(100, { riesgoLesion: -10, fisico: -1, colocacion: 2 }, "Menos saltos y más cabeza. Llegas antes sin correr más.")),
      op("Tratamiento de choque",
        bien(50, { fisico: 5, riesgoLesion: -5 }, "Saltas como hace cinco años."),
        mal(50, { fisico: -3, riesgoLesion: 8 }, "Las rodillas te lo cobran con intereses.")),
      opPide({ dinero: 30000 }, "La mejor clínica de Europa",
        bien(85, { dinero: -30000, fisico: 5, riesgoLesion: -14 }, "Cara, lejana y milagrosa."),
        nada(15, { dinero: -30000, riesgoLesion: -5 }, "Unas vistas preciosas y una mejoría discreta.")),
    ] },
  { id: "canterano", titulo: "Vestuario", si: (j) => j.edad >= 27,
    texto: () => "Sube de la cantera alguien con diecisiete años, tu misma posición y ningún respeto por las jerarquías.",
    opciones: [
      op("Enseñarle todo lo que sabes",
        bien(100, { liderazgo: 4, moral: 1 }, "Aprende rápido. Quizá demasiado.", tras("aprendiz", 4, 6))),
      op("Marcar territorio",
        bien(50, { ataque: 1, defensa: 1, fisico: 2 }, "La competencia te sienta de maravilla."),
        mal(50, { liderazgo: -3, reputacion: -2 }, "El vestuario se pone de su parte.")),
    ] },
];

/* ---------------- Durante la temporada ---------------- */
const NUEVOS_TEMPORADA = [
  { id: "bus", titulo: "Carretera", si: (j) => j.club.division === "segunda",
    texto: () => "Tres de la mañana. El autobús del equipo se avería a 200 km de casa y mañana hay partido.",
    opciones: [
      op("Organizar un karaoke hasta que llegue la grúa",
        bien(70, { liderazgo: 3, moral: 4 }, "Nadie duerme, pero el equipo sale de ahí siendo una piña."),
        mal(30, { fisico: -2 }, "Llegáis sin voz y sin piernas.")),
      op("Dormir en el suelo del pasillo",
        nada(100, { fisico: 1, moral: -1 }, "Te levantas con la marca del reposabrazos en la cara, pero algo has descansado.")),
      op("Pagar taxis para todo el equipo",
        bien(100, { dinero: -1500, reputacion: 3, moral: 2 }, "Seis taxis en fila por la autovía. La foto sale en la prensa local.")),
    ] },
  { id: "arbitro", titulo: "Bola dudosa",
    texto: () => "Bola de set. El árbitro la da fuera, pero tú has notado cómo te rozaba los dedos. Nadie más lo ha visto.",
    opciones: [
      op("Levantar la mano y reconocerlo",
        bien(75, { reputacion: 7, liderazgo: 2 }, "El pabellón entero se pone en pie, también la grada rival.", tras("fairplay", 2, 4)),
        mal(25, { moral: -4, reputacion: 2 }, "Perdéis el set y el partido. Tu entrenador no te mira en todo el viaje.")),
      op("Callarte",
        bien(60, { moral: 1 }, "Set para vosotros. Nadie pregunta nada."),
        mal(40, { reputacion: -7 }, "La repetición a cámara lenta da la vuelta a las redes esa misma noche.")),
    ] },
  { id: "racha", titulo: "En racha", si: (j) => j.moral >= 70,
    texto: () => "Llevas cinco partidos en los que te sale todo. Juegas con los mismos calcetines desde el primero.",
    opciones: [
      op("No lavarlos jamás",
        bien(50, { moral: 6, reputacion: 3 }, "Siete partidos. El vestuario te ha hecho un altar, y una zona de cuarentena."),
        mal(50, { moral: -2 }, "Alguien los mete en la lavadora «sin querer». Se acaba la racha.")),
      op("Aprovechar para arriesgar más",
        bien(55, { ataque: 2, saque: 2 }, "Cuando todo entra, es el momento de probarlo todo."),
        mal(45, { moral: -3 }, "La racha se rompe justo ese día.")),
    ] },
  { id: "bache", titulo: "Cabeza", si: (j) => j.moral <= 55,
    texto: () => "Hace semanas que te cuesta levantarte para ir a entrenar. No es el cuerpo.",
    opciones: [
      op("Hablar con la psicóloga del club",
        bien(90, { moral: 14 }, "No se arregla en un día, pero vuelves a tener ganas de que llegue el partido."),
        nada(10, { moral: 4 }, "Os cuesta entenderos, aunque decirlo en voz alta ya ayuda.")),
      op("Pedir una semana en casa",
        bien(75, { moral: 9, fisico: -1 }, "Comida de casa, móvil apagado y largas siestas."),
        mal(25, { moral: 3, reputacion: -3 }, "Descansas, pero alguien filtra que «te falta compromiso con el proyecto».")),
      op("Apretar los dientes",
        bien(20, { fisico: 2, moral: 4 }, "Un partidazo te saca del pozo."),
        mal(80, { moral: -8 }, "Cada semana pesa un poco más que la anterior.")),
    ] },
  { id: "penya", titulo: "La grada", si: (j) => j.historialTemporadas.length >= 2,
    texto: (j) => `La peña ha pintado una pancarta de ocho metros con tu cara. No te pareces en nada, pero pone «${j.nombre.toUpperCase()}».`,
    opciones: [
      op("Subir a la grada a darles la camiseta",
        bien(100, { reputacion: 5, moral: 4 }, "Te cantan una canción. Rima fatal y no se te va de la cabeza.")),
      op("Aplaudir desde la pista",
        bien(100, { moral: 2 }, "Se oye tu nombre hasta el túnel de vestuarios.")),
    ] },
  { id: "tuit", titulo: "Redes",
    texto: () => "Alguien rescata un mensaje tuyo de cuando tenías catorce años metiéndote con tu actual entrenador.",
    opciones: [
      op("Pedir perdón con humor",
        bien(70, { reputacion: 5, moral: 1 }, "Lo lees en voz alta en rueda de prensa, delante de él. Se parte de risa."),
        mal(30, { moral: -3 }, "Tu entrenador no le ve la gracia. Te toca banquillo.")),
      op("Borrarlo y hacer como si nada",
        nada(50, {}, "Mañana hay otro escándalo y nadie se acuerda."),
        mal(50, { reputacion: -5 }, "Demasiado tarde: ya es un meme.")),
    ] },
  { id: "tactica", titulo: "Tiempo muerto",
    texto: () => "2-2 y 13-13. El entrenador dibuja una jugada, pero tú has visto que el bloqueo rival cojea por la derecha.",
    opciones: [
      op("Seguir la pizarra",
        bien(55, { moral: 3 }, "Sale tal cual estaba dibujada."),
        mal(45, { moral: -2 }, "Os leen la jugada como un libro abierto.")),
      opPide({ liderazgo: 40 }, "Decirlo en voz alta",
        bien(75, { liderazgo: 5, reputacion: 4 }, "Dos bolas por la derecha. Dos puntos. El partido es vuestro."),
        mal(25, { liderazgo: -2, moral: -3 }, "No cojeaba. Era una trampa.")),
      op("Cambiarlo por tu cuenta",
        bien(45, { reputacion: 6, ataque: 1 }, "Punto. El entrenador grita y luego te abraza."),
        mal(55, { reputacion: -4, moral: -3 }, "Fallas, y todo el pabellón sabe de quién ha sido la idea.")),
    ] },
  { id: "infiltrarse", titulo: "Enfermería",
    texto: () => "Partido grande el sábado y tienes el hombro inflamado. El médico puede infiltrarte. O puedes parar.",
    opciones: [
      op("Infiltrarte y jugar",
        bien(50, { reputacion: 7, moral: 3, riesgoLesion: 4 }, "Partido épico con un hombro prestado."),
        mal(50, { fisico: -4, riesgoLesion: 12 }, "El dolor vuelve multiplicado por tres.", tras("hombro", 3, 5))),
      op("Verlo desde la grada",
        nada(100, { moral: -2, riesgoLesion: -5 }, "Sufres más que en la pista, pero el hombro te lo agradece.")),
    ] },
  { id: "apuestas", titulo: "Un desconocido", unaVez: true,
    texto: () => "Un desconocido muy educado te ofrece 30.000 € por fallar tres saques en el primer set.",
    opciones: [
      op("Denunciarlo",
        bien(100, { reputacion: 10, moral: 3 }, "Declaras durante horas. Semanas después cae una red entera.")),
      op("Marcharte sin decir nada",
        nada(100, { moral: -4 }, "No lo haces, pero tampoco lo cuentas. Duermes regular.", tras("silencio", 2, 3))),
      op("Coger el sobre",
        mal(100, { dinero: 30000, moral: -10, reputacion: -2 }, "Tres saques a la red. Nadie sospecha nada. Todavía.", tras("amano", 2, 4))),
    ] },
  { id: "hinchada_rival", titulo: "Pista caliente",
    texto: () => "Pabellón rival, seis mil gargantas y todas saben cómo se llama tu madre.",
    opciones: [
      op("Mandarles callar con el dedo",
        bien(45, { reputacion: 6, moral: 4 }, "Ace. Dedo a los labios. La foto del año."),
        mal(55, { moral: -3, reputacion: -2 }, "Fallas el saque siguiente. No se callan en dos horas.")),
      op("Cerrar los ojos y respirar",
        bien(75, { liderazgo: 2, moral: 2 }, "De repente solo oyes el bote del balón."),
        nada(25, {}, "Respiras. Siguen ahí. Sobrevives.")),
      op("Lanzarles un beso",
        bien(60, { reputacion: 5, moral: 3 }, "Hasta ellos se ríen. Al acabar te piden fotos."),
        mal(40, { moral: -1, dinero: -500 }, "Multa por provocación. Ha valido la pena, más o menos.")),
    ] },
  { id: "boda", titulo: "Vida", unaVez: true, si: (j) => j.edad >= 22,
    texto: () => "Tu mejor amistad se casa el mismo día de un partido. Quiere que des el discurso.",
    opciones: [
      op("Ir a la boda",
        bien(60, { moral: 9 }, "Lloras tú más que nadie. El equipo gana sin ti y nadie te lo reprocha."),
        mal(40, { moral: 5, reputacion: -5 }, "El discurso, precioso. El equipo pierde 3-0 y tu silla vacía sale en la tele.")),
      op("Jugar y mandar un vídeo",
        nada(100, { moral: -4, reputacion: 2 }, "Ponen tu vídeo en la pantalla grande. Tú lo ves desde el autobús.")),
      opPide({ dinero: 8000 }, "Avión privado y llegar al baile",
        bien(100, { dinero: -8000, moral: 10, reputacion: 2 }, "Apareces con las rodilleras puestas. Se cae la carpa.")),
    ] },
  { id: "impagos", titulo: "El club", si: (j) => j.club.division === "segunda",
    texto: () => "El club lleva dos meses sin pagar. El vestuario habla de no saltar a la pista el sábado.",
    opciones: [
      op("Apoyar el plante",
        bien(50, { liderazgo: 4, dinero: 3000 }, "El presidente encuentra el dinero en cuarenta y ocho horas. Qué casualidad."),
        mal(50, { reputacion: -4, moral: -3 }, "Partido perdido por incomparecencia, y seguís sin cobrar.")),
      op("Jugar y negociar después",
        nada(60, { dinero: 1500, moral: -1 }, "Cobráis la mitad y una promesa."),
        mal(40, { moral: -4 }, "Ganáis el partido. De cobrar, ni rastro.")),
      opPide({ dinero: 15000 }, "Adelantar tú los sueldos",
        bien(100, { dinero: -12000, liderazgo: 8, reputacion: 6 }, "Nadie olvidará que pagaste la luz de media plantilla.")),
    ] },
  { id: "hospital", titulo: "Visita",
    texto: () => "En la planta infantil del hospital, una niña te pide que ganes el domingo. Con mucha seriedad.",
    opciones: [
      op("Prometerlo",
        bien(55, { moral: 7, reputacion: 4 }, "Ganáis. El lunes vuelves con el balón firmado por todo el equipo."),
        mal(45, { moral: -4 }, "Perdéis. Vuelves igual. «Bueno, el siguiente», te dice.")),
      op("Prometer que lo darás todo",
        bien(100, { moral: 3 }, "«Eso lo dicen todos», contesta. Tiene razón.")),
    ] },
  { id: "ferrari", titulo: "Escaparate", unaVez: true, si: (j) => j.dinero >= 80000,
    texto: () => "Un deportivo rojo en el escaparate. Llevas pasando por delante toda la semana.",
    opciones: [
      op("Comprarlo",
        bien(45, { dinero: -70000, moral: 9 }, "Suena como una orquesta. Aparcarlo es otro deporte."),
        mal(55, { dinero: -78000, moral: 2, reputacion: -4 }, "A la semana lo rayas contra una columna. Hay vídeo.")),
      op("Seguir con tu utilitario",
        bien(100, { moral: 1, liderazgo: 1 }, "Los más jóvenes del equipo te piden que les lleves. Caben cinco.")),
    ] },
  { id: "capitania", titulo: "Vestuario", si: (j) => j.atributos.liderazgo >= 50,
    texto: () => "Dos pesos pesados del vestuario no se hablan. El equipo se está partiendo en dos.",
    opciones: [
      op("Encerrarlos en el cuarto de material",
        bien(60, { liderazgo: 5, moral: 4 }, "Salen riéndose una hora después. Nadie sabe qué pasó ahí dentro."),
        mal(40, { liderazgo: -2, moral: -3 }, "Salen peor de lo que entraron, y ahora contra ti.")),
      op("Cena de equipo sin móviles",
        bien(80, { moral: 3, liderazgo: 2, dinero: -600 }, "A los postres ya comparten cuchara."),
        nada(20, { dinero: -600 }, "Se sientan en puntas opuestas, pero al menos vienen.")),
      op("Que se arreglen solos",
        mal(70, { moral: -4 }, "Dos equipos en el mismo vestuario."),
        bien(30, { moral: 1 }, "Se arreglan solos. A veces pasa.")),
    ] },
  { id: "bufon", titulo: "Vestuario",
    texto: () => "Alguien ha llenado tu taquilla de espuma de afeitar. Las risas vienen del fondo.",
    opciones: [
      op("Venganza a lo grande",
        bien(65, { moral: 6, liderazgo: 1 }, "Un gallo vivo en las duchas. El listón está ya en otro nivel."),
        mal(35, { dinero: -900, moral: 1 }, "Se rompe una tubería. La factura lleva tu nombre.")),
      op("Limpiarlo y sonreír",
        bien(100, { moral: 1 }, "No saben si has sido tú quien puso sal en el café. Has sido tú.")),
    ] },
  { id: "extranjero_casa", titulo: "Videollamada", si: fuera,
    texto: () => "Tu abuela cumple noventa años. En la pantalla te ha guardado sitio en la mesa.",
    opciones: [
      op("Coger el primer vuelo",
        bien(75, { moral: 9, dinero: -900 }, "Entras por la puerta con el chándal del equipo. Casi os da algo a los dos."),
        mal(25, { moral: 5, reputacion: -3 }, "Merece la pena, aunque el club te multe por no avisar.")),
      op("Soplar las velas por videollamada",
        nada(100, { moral: -3 }, "La imagen se congela justo en el aplauso.")),
    ] },
  { id: "record", titulo: "A un punto de la historia", si: (j) => j.estadisticasCarrera.puntosTotales >= 1500,
    texto: () => "Estás a un punto de tu mejor marca. Bola perfecta para ti, y alguien completamente solo a tu lado.",
    opciones: [
      op("Rematarla tú",
        bien(60, { reputacion: 6, moral: 4 }, "Clavada en la línea. Paran el partido para darte el balón."),
        mal(40, { moral: -3, liderazgo: -2 }, "Bloqueada. El balón, y la cara de quien estaba solo.")),
      op("Dársela a quien está solo",
        bien(100, { liderazgo: 5, moral: 1 }, "Punto. El récord cae dos jugadas después y todo el equipo te levanta.")),
    ] },
  { id: "veterano", titulo: "Relevo", si: (j) => j.edad >= 33,
    texto: () => "El entrenador te lo dice mirando al suelo: este año saldrás desde el banquillo.",
    opciones: [
      op("Aceptarlo y ser quien más anime",
        bien(100, { liderazgo: 5, moral: -2, riesgoLesion: -5 }, "En cada tiempo muerto te miran a ti.")),
      op("Ganarte el sitio otra vez",
        bien(45, { fisico: 3, ataque: 2, defensa: 2, moral: 5 }, "Tres semanas brutales y vuelves al equipo titular."),
        mal(55, { riesgoLesion: 9, moral: -4 }, "El cuerpo contesta por ti.")),
    ] },
  { id: "rival_prensa", titulo: "Rueda de prensa", si: (j) => j.rival && j.rival.v + j.rival.d >= 1,
    texto: (j) => `«¿${j.nombre}? No me suena», ha dicho ${j.rival.nombre} en la radio. Os habéis cruzado ${j.rival.v + j.rival.d === 1 ? "una vez" : `${j.rival.v + j.rival.d} veces`}.`,
    opciones: [
      op("Contestar con un vídeo de tus mejores puntos",
        bien(55, { reputacion: 6, moral: 3 }, "Dos millones de visitas. Ahora ya le suenas."),
        mal(45, { reputacion: -2, moral: -2 }, "Contesta con otro vídeo. El suyo es mejor.")),
      op("Guardártelo para la pista",
        bien(100, { ataque: 1, defensa: 1, moral: 1 }, "Pegas el recorte en la taquilla.")),
    ] },
  { id: "rival_ayuda", titulo: "Tu rival", unaVez: true, si: (j) => j.rival && j.rival.v + j.rival.d >= 2,
    texto: (j) => `${j.rival.nombre} se queda en el suelo en pleno partido, con las manos en la rodilla. La jugada sigue.`,
    opciones: [
      op("Parar y pedir asistencia",
        bien(100, { reputacion: 7, liderazgo: 3 }, "Te aprieta la mano sin decir nada. Años de rivalidad en un gesto.", tras("rival_deuda", 2, 4))),
      op("Terminar la jugada",
        bien(50, { moral: 2 }, "Punto. Nadie lo celebra mucho."),
        mal(50, { reputacion: -5, moral: -3 }, "Punto. Silbidos de las dos aficiones.")),
    ] },
];

/* ---------------- Consecuencias de decisiones pasadas ---------------- */
const CONSECUENCIAS = {
  vecino: {
    texto: () => "Primer entrenamiento y hay una cara nueva en el equipo que no para de sonreírte. Es el chaval del barrio. Lleva aquel balón bajo el brazo.",
    opciones: [
      op("Pedir compartir habitación en los viajes",
        bien(100, { moral: 12, liderazgo: 3 }, "«Te dije que jugaría contigo».")),
      op("Exigirle más que a nadie",
        bien(100, { liderazgo: 6, moral: 5 }, "Se queja todos los días. No falta ninguno.")),
    ] },
  titulo: {
    texto: () => "Llega un sobre de la universidad. Has terminado la carrera, entre autobuses y hoteles.",
    opciones: [
      op("Asesorar tú tus contratos",
        bien(100, { dinero: 14000, moral: 4 }, "Lees la letra pequeña. Resulta que había mucha.")),
      op("Dar charlas a la cantera",
        bien(100, { liderazgo: 5, reputacion: 4, moral: 4 }, "La mitad se matricula. La otra mitad te pide apuntes.")),
    ] },
  gimnasio: {
    texto: () => "Llama tu socio del gimnasio, y no sabes leerle la voz. Quiere verte hoy.",
    opciones: [
      op("Vender tu parte ya",
        bien(70, { dinero: 32000 }, "Te llevas 32.000 € y una bolsa de deporte."),
        mal(30, { dinero: 9000, moral: -2 }, "Recuperas 9.000 €. El resto lo apuntas como experiencia.")),
      op("Abrir un segundo local",
        bien(50, { dinero: 70000, moral: 5 }, "Cadena de seis gimnasios. Tu cara está en las toallas."),
        mal(50, { dinero: -15000, moral: -5 }, "Cierran los dos. Os quedáis con cuarenta bicicletas estáticas.")),
    ] },
  gimnasio_mini: {
    texto: () => "Aquel gimnasio en el que pusiste 5.000 € cumple años. Te invitan a la fiesta.",
    opciones: [
      op("Ir y recoger tu parte",
        bien(75, { dinero: 11000, moral: 2 }, "Doblas la inversión y te comes media tarta."),
        nada(25, { dinero: 5000 }, "Recuperas lo que pusiste. Ni tan mal.")),
      op("Regalar tu parte para becas",
        bien(100, { reputacion: 7, moral: 5 }, "Doce chavales entrenan gratis bajo una placa con tu nombre.")),
    ] },
  lealtad: {
    texto: () => "Tu representante de siempre ha crecido, y mucho. «Me esperaste cuando no era nadie. Me toca».",
    opciones: [
      op("Un gran contrato publicitario",
        bien(100, { dinero: 28000, reputacion: 4 }, "Tu cara, a doce metros de altura, en plena autopista.")),
      op("Que te busque un proyecto deportivo",
        bien(100, { reputacion: 12, moral: 4 }, "De repente tu nombre suena en despachos que no sabías que existían.")),
    ] },
  aprendiz: {
    texto: () => "¿Recuerdas a quien subió de la cantera? Hoy es una estrella, y en la entrevista le preguntan a quién se lo debe todo.",
    opciones: [
      op("Ver la entrevista en casa",
        bien(100, { moral: 10, reputacion: 6 }, "Dice tu nombre. Dos veces.")),
      op("Retarle a un uno contra uno",
        bien(50, { moral: 8, fisico: 2 }, "Ganas. Aún quedan cosas que no le has enseñado."),
        nada(50, { moral: 4 }, "Pierdes por mucho. Nunca te había gustado tanto perder.")),
    ] },
  fairplay: {
    texto: () => "Una federación de colegios quiere poner tu nombre a su torneo, por aquella bola que reconociste.",
    opciones: [
      op("Entregar tú los trofeos",
        bien(100, { moral: 6, reputacion: 6 }, "Cuatrocientos niños, un solo megáfono y muchísimas preguntas.")),
      op("Dirigir un entrenamiento",
        bien(100, { liderazgo: 5, moral: 4 }, "Aprenden a sacar y, sobre todo, a levantar la mano.")),
    ] },
  hombro: {
    texto: () => "El hombro que te infiltraste aquella vez vuelve a llamar a la puerta. La resonancia no es bonita.",
    opciones: [
      op("Operarte",
        bien(75, { fisico: -2, riesgoLesion: -15 }, "Tres meses de gomas y paciencia. Queda como nuevo."),
        mal(25, { fisico: -5, ataque: -3, riesgoLesion: -8 }, "Ya no duele, pero la bola no sale igual.")),
      op("Convivir con el dolor",
        nada(45, { ataque: -1 }, "Aprendes a rematar de otra manera."),
        mal(55, { ataque: -3, riesgoLesion: 10 }, "Cada remate es una lotería.")),
    ] },
  silencio: {
    texto: () => "Detienen a aquel desconocido tan educado. En su agenda aparece tu nombre, con un «no» al lado.",
    opciones: [
      op("Contarlo todo",
        bien(80, { reputacion: 7, moral: 7 }, "Tarde, pero limpio. Vuelves a dormir bien."),
        mal(20, { reputacion: -4, moral: 3 }, "«¿Y por qué no lo dijo entonces?», pregunta la prensa.")),
      op("Que hable tu abogado",
        nada(100, { dinero: -4000, moral: -2 }, "Un comunicado de tres líneas y una factura de tres páginas.")),
    ] },
  amano: {
    texto: () => "La policía ha estado en el club. Tienen una grabación de aquellos tres saques y del sobre.",
    opciones: [
      op("Confesar",
        mal(100, { dinero: -45000, reputacion: -25, moral: -10, liderazgo: -6 }, "Multa, portadas y meses de silbidos. Al menos se ha acabado.")),
      op("Negarlo todo",
        nada(35, { moral: -8, dinero: -10000 }, "Archivan el caso por falta de pruebas. Tú sabes la verdad."),
        mal(65, { dinero: -60000, reputacion: -40, moral: -15, liderazgo: -10 }, "Hay más grabaciones. Tu nombre queda manchado para mucho tiempo.")),
    ] },
  rival_deuda: {
    texto: (j) => `${j.rival.nombre} te llama. Aún recuerda que paraste aquella jugada. «Te debo una. ¿Entrenamos juntos este verano?».`,
    opciones: [
      op("Aprender sus trucos",
        bien(100, { ataque: 3, defensa: 3, saque: 2 }, "Sois idénticos en todo menos en la camiseta.")),
      op("Organizar un partido benéfico",
        bien(100, { reputacion: 9, moral: 6, liderazgo: 2 }, "Lleno absoluto. Se queda en empate, que para algo es benéfico.")),
    ] },
};

/* Los de siempre no llevaban id: se les da uno estable por su orden. */
const conId = (lista, letra) => lista.map((e, i) => ({ id: `${letra}${i}`, ...e }));

export const EVENTOS_PRETEMPORADA = [...conId(PRE_BASE, "p"), ...NUEVOS_PRETEMPORADA];
export const EVENTOS_TEMPORADA = [...conId(TEMP_BASE, "t"), ...NUEVOS_TEMPORADA];
export { CONSECUENCIAS };

/* ---------------- Punto decisivo ----------------
   Qué se juega en cada partido y qué jugadas le tocan a cada puesto.
   modo "hueco": hay que cazar la zona libre. modo "lectura": hay que adivinar
   adónde va el balón; esperar aclara la jugada, pero se llega más tarde. */
export const PARTIDOS = {
  liga:        { titulo: "La final de liga",      premio: "Si ganas, la liga es vuestra.", dureza: 6 },
  copa:        { titulo: "La final de copa",      premio: "Un partido. Un trofeo.", dureza: 6 },
  ascenso:     { titulo: "A un paso de primera",  premio: "Si ganas, subís de división.", dureza: 4 },
  permanencia: { titulo: "Por la permanencia",    premio: "Si pierdes, bajáis a segunda.", dureza: 3 },
  duelo:       { titulo: "Cara a cara",           premio: "El orgullo, y mucho más.", dureza: 3 },
};
export const JUGADAS = {
  remate:     { atributo: "ataque",     modo: "hueco",   filas: 3, orden: "Remata",   ayuda: "Toca una zona cuando su porcentaje esté alto.", exito: "¡Punto!", fallo: ["Bloqueada", "Fuera", "Defendida"] },
  saque:      { atributo: "saque",      modo: "hueco",   filas: 3, orden: "Saca",     ayuda: "Busca el hueco: los porcentajes suben y bajan.", exito: "¡Ace!", fallo: ["A la red", "Fuera"] },
  colocacion: { atributo: "colocacion", modo: "hueco",   filas: 1, orden: "Coloca",   ayuda: "Dásela a quien tenga menos bloqueo.", exito: "¡Punto!", fallo: ["Bloqueada", "Leída"], etiquetas: ["Zona 4", "Centro", "Zona 2"] },
  bloqueo:    { atributo: "bloqueo",    modo: "lectura", filas: 1, orden: "Bloquea",  ayuda: "Adivina por dónde atacan. Si esperas mucho, no llegas.", exito: "¡Bloqueo!", fallo: ["Por el otro lado", "Se cuela"], etiquetas: ["Zona 4", "Centro", "Zona 2"] },
  defensa:    { atributo: "defensa",    modo: "lectura", filas: 3, orden: "Defiende", ayuda: "Lee adónde va el balón. Si esperas mucho, no llegas.", exito: "¡Salvada!", fallo: ["Al suelo", "No llegas"] },
  recepcion:  { atributo: "recepcion",  modo: "lectura", filas: 3, orden: "Recibe",   ayuda: "Lee el saque y ponte debajo. Si esperas mucho, no llegas.", exito: "¡Perfecta!", fallo: ["Al suelo", "Se te va"] },
};
export const JUGADAS_PUESTO = {
  receptor:  ["remate", "recepcion", "saque"],
  central:   ["bloqueo", "remate", "saque"],
  opuesto:   ["remate", "saque", "bloqueo"],
  colocador: ["colocacion", "saque", "defensa"],
  libero:    ["recepcion", "defensa", "defensa"],
};

/* Apellidos inventados para los rivales: sin género ni jugadores reales. */
export const RIVALES = ["Varga", "Lindqvist", "Okonkwo", "Marchetti", "Kowalczyk", "Takeda", "Ferreira", "Dragović", "Beaumont", "Arrieta", "Novák", "Salcedo", "Haugen", "Moreau", "Petrov", "Santoro", "Aguirre", "Nakamura", "Yilmaz", "Costa", "Zielinski", "Bergström", "Keller", "Mbaye"];

/* Titulares de prensa para el resumen: el primero que encaja, al azar. */
export const TITULARES = [
  { si: (j, r) => r.esCampeon && r.copa, textos: ["Liga y copa: el año perfecto existe", "Lo han ganado todo"] },
  { si: (j, r) => r.esCampeon, textos: ["Título de liga: la ciudad no duerme", "Un equipo para la historia", "La liga ya tiene dueño"] },
  { si: (j, r) => r.copa, textos: ["La copa se viene a casa", "Noche de copa, noche de gloria"] },
  { si: (j, r) => r.partido?.ganado && r.partido.tipo === "permanencia", textos: ["Salvados sobre la bocina", "Un milagro llamado permanencia"] },
  { si: (j, r) => r.partido && !r.partido.ganado && r.partido.tipo === "liga", textos: ["Tan cerca que duele", "El trofeo pasó de largo"] },
  { si: (j, r) => r.partido && !r.partido.ganado && r.partido.tipo === "copa", textos: ["La copa se escapa en el último punto"] },
  { si: (j, r) => r.descensoDivision, textos: ["Lágrimas en el pabellón: a segunda", "El año que nadie querrá recordar"] },
  { si: (j, r) => r.ascensoDivision, textos: ["¡Primera, allá vamos!", "La ciudad ya tiene equipo de primera"] },
  { si: (j, r) => r.lesionado, textos: ["La enfermería se cobra otra temporada", "El equipo echó de menos su dorsal"] },
  { si: (j) => j.edad <= 18, textos: ["Apunten este nombre", "Tiene edad de juvenil y juega como si nada"] },
  { si: (j, r) => j.edad >= 34 && r.titular, textos: ["El tiempo no pasa para todos igual", "Quien tuvo, retuvo"] },
  { si: (j, r) => r.titular && r.overall >= 80, textos: ["De otro planeta", "Imparable de principio a fin"] },
  { si: (j, r) => !r.titular, textos: ["Paciencia: su momento llegará", "Mucho banquillo y pocas quejas"] },
  { si: (j, r) => r.temporadaDificil, textos: ["Un curso para el olvido", "Nada salió como estaba previsto"] },
  { si: () => true, textos: ["Temporada de trabajo callado", "Cumplió, que no es poco", "Un paso más en el camino"] },
];
