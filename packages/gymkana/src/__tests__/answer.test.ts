// The writing mode's checking: El Rincón de la Gymkana's cases, score by score, and the rules added here (the whole
// name, its parts, the generic words written, what a comma adds and the other stations).
import { describe, expect, it } from 'vitest';
import {
  CORRECT_SCORE,
  alternatives,
  checkAnswer,
  isCorrect,
  judgeAnswer,
  normalize,
} from '../answer';

/** [written, the station's name, El Rincón's score] */
const CASES: [string, string, number][] = [
  ['Músculo recto lateral', 'Músculo recto lateral', 1],
  ['musculo recto lateral', 'Músculo recto lateral', 1],
  ['MÚSCULO RECTO LATERAL', 'Músculo recto lateral', 1],
  ['recto lateral', 'Músculo recto lateral', 1],
  ['lateral recto', 'Músculo recto lateral', 1],
  ['m. recto lateral', 'Músculo recto lateral', 1],
  ['m recto lateral', 'Músculo recto lateral', 1],
  ['M.recto lateral', 'Músculo recto lateral', 1],
  ['recto lateal', 'Músculo recto lateral', 0.95],
  ['rrecto lateral', 'Músculo recto lateral', 0.95],
  ['recto medial', 'Músculo recto lateral', 0],
  ['recto', 'Músculo recto lateral', 0],
  ['músculo recto', 'Músculo recto lateral', 0],
  ['arteria recto lateral', 'Músculo recto lateral', 0],
  ['recto lateral superior', 'Músculo recto lateral', 0],
  ['', 'Músculo recto lateral', 0],
  ['   ', 'Músculo recto lateral', 0],
  ['Arteria carótida interna', 'Arteria carótida interna', 1],
  ['carotida interna', 'Arteria carótida interna', 1],
  ['a. carótida interna', 'Arteria carótida interna', 1],
  ['a carotida interna', 'Arteria carótida interna', 1],
  ['carótida externa', 'Arteria carótida interna', 0],
  ['arteria carótida externa', 'Arteria carótida interna', 0],
  ['carotida internaa', 'Arteria carótida interna', 0.95],
  ['karotida interna', 'Arteria carótida interna', 0.95],
  ['vena carótida interna', 'Arteria carótida interna', 0],
  ['v. carótida interna', 'Arteria carótida interna', 0],
  ['carótida', 'Arteria carótida interna', 0],
  ['interna carótida', 'Arteria carótida interna', 1],
  ['Vena yugular interna', 'Vena yugular interna', 1],
  ['yugular interna', 'Vena yugular interna', 1],
  ['v. yugular interna', 'Vena yugular interna', 1],
  ['arteria yugular interna', 'Vena yugular interna', 0],
  ['yugular externa', 'Vena yugular interna', 0],
  ['yugular anterior', 'Vena yugular interna', 0],
  ['vena yugular', 'Vena yugular interna', 0],
  ['yugulr interna', 'Vena yugular interna', 0.95],
  ['Nervio facial', 'Nervio facial', 1],
  ['n. facial', 'Nervio facial', 1],
  ['n facial', 'Nervio facial', 1],
  ['facial', 'Nervio facial', 1],
  ['fascial', 'Nervio facial', 0.95],
  ['arteria facial', 'Nervio facial', 0],
  ['vena facial', 'Nervio facial', 0],
  ['Ligamento esfenomandibular', 'Ligamento esfenomandibular', 1],
  ['lig. esfenomandibular', 'Ligamento esfenomandibular', 1],
  ['esfenomandibular', 'Ligamento esfenomandibular', 1],
  ['esfenomandibualr', 'Ligamento esfenomandibular', 0.95],
  ['estilomandibular', 'Ligamento esfenomandibular', 0],
  ['Glándula parótida', 'Glándula parótida', 1],
  ['gl. parótida', 'Glándula parótida', 1],
  ['parotida', 'Glándula parótida', 1],
  ['parotyda', 'Glándula parótida', 0.95],
  ['glandula submandibular', 'Glándula parótida', 0],
  ['Músculo pterigoideo lateral', 'Músculo pterigoideo lateral', 1],
  ['pterigoideo lateral', 'Músculo pterigoideo lateral', 1],
  ['pterigoideo medial', 'Músculo pterigoideo lateral', 0],
  ['pterigoideo lateral superior', 'Músculo pterigoideo lateral', 0],
  ['pterigoideo', 'Músculo pterigoideo lateral', 0],
  ['ptérigoideo lateral', 'Músculo pterigoideo lateral', 1],
  ['pterygoideo lateral', 'Músculo pterigoideo lateral', 0.95],
  ['hueso cigomatico', 'Hueso cigomático (hueso malar)', 1],
  ['hueso malar', 'Hueso cigomático (hueso malar)', 1],
  ['malar', 'Hueso cigomático (hueso malar)', 1],
  ['hueso temporal', 'Hueso cigomático (hueso malar)', 0],
  ['hueso malar superior', 'Hueso cigomático (hueso malar)', 0],
  ['cigomatico hueso', 'Hueso cigomático (hueso malar)', 1],
  ['punto de Erb', 'Punto nervioso del cuello (punto de Erb)', 1],
  ['punto nervioso del cuello', 'Punto nervioso del cuello (punto de Erb)', 1],
  ['punto nervioso', 'Punto nervioso del cuello (punto de Erb)', 0],
  ['Notocorda', 'Notocorda (N)', 1],
  ['N', 'Notocorda (N)', 0],
  ['notocordio', 'Notocorda (N)', 0.95],
  ['Pelvis renal', 'Pelvis renal (prn)', 1],
  ['prn', 'Pelvis renal (prn)', 0],
  ['Mesodermo somítico', 'Mesodermo somítico o paraxial', 1],
  ['mesodermo paraxial', 'Mesodermo somítico o paraxial', 1],
  ['mesodermo somítico o paraxial', 'Mesodermo somítico o paraxial', 1],
  ['mesodermo lateral', 'Mesodermo somítico o paraxial', 0],
  ['Macrófago', 'Macrófago o célula de Hofbauer', 1],
  ['célula de Hofbauer', 'Macrófago o célula de Hofbauer', 1],
  ['macrofago o celula de hofbauer', 'Macrófago o célula de Hofbauer', 1],
  ['mesonefros', 'Metanefros', 0],
  ['metanefros', 'Metanefros', 1],
  ['metanefro', 'Metanefros', 1],
  ['metanefross', 'Metanefros', 0.95],
  ['ectodermo', 'Endodermo', 0],
  ['endodermo', 'Endodermo', 1],
  ['Hueso hioides', 'Hueso hioides', 1],
  ['hioides', 'Hueso hioides', 1],
  ['hiodes', 'Hueso hioides', 0.95],
  ['Seno maxilar', 'Seno maxilar', 1],
  ['seno maxilar', 'Seno maxilar', 1],
  ['maxilar', 'Seno maxilar', 1],
  ['seno frontal', 'Seno maxilar', 0],
  ['Músculos suprahioideos', 'Músculos suprahioideos', 1],
  ['mm. suprahioideos', 'Músculos suprahioideos', 1],
  ['suprahioideo', 'Músculos suprahioideos', 1],
  ['infrahioideos', 'Músculos suprahioideos', 0],
  ['Ramo marginal mandibular del nervio facial', 'Ramo marginal mandibular del nervio facial', 1],
  ['r. marginal mandibular del n. facial', 'Ramo marginal mandibular del nervio facial', 1],
  ['marginal mandibular facial', 'Ramo marginal mandibular del nervio facial', 1],
  ['ramo marginal mandibular', 'Ramo marginal mandibular del nervio facial', 0],
  ['ramo cervical del nervio facial', 'Ramo marginal mandibular del nervio facial', 0],
  ['Arteria tiroidea superior', 'Arteria tiroidea superior', 1],
  ['tiroidea superior', 'Arteria tiroidea superior', 1],
  ['tiroidea inferior', 'Arteria tiroidea superior', 0],
  ['tiroidea superor', 'Arteria tiroidea superior', 0.95],
  ['a tiroidea superior', 'Arteria tiroidea superior', 1],
  ['vena tiroidea superior', 'Arteria tiroidea superior', 0],
  ['Músculo oblicuo superior', 'Músculo oblicuo superior', 1],
  ['oblicuo inferior', 'Músculo oblicuo superior', 0],
  ['recto superior', 'Músculo oblicuo superior', 0],
  ['Nervio laríngeo recurrente', 'Nervio laríngeo recurrente', 1],
  ['laringeo recurrente', 'Nervio laríngeo recurrente', 1],
  ['recurrente laríngeo', 'Nervio laríngeo recurrente', 1],
  ['nervio laríngeo superior', 'Nervio laríngeo recurrente', 0],
  ['Arteria vertebral', 'Arteria vertebral', 1],
  ['vertebral', 'Arteria vertebral', 1],
  ['a. vertebral derecha', 'Arteria vertebral', 0],
  ['Cartílago aritenoides', 'Cartílago aritenoides', 1],
  ['aritenoides', 'Cartílago aritenoides', 0],
  ['artenoides', 'Cartílago aritenoides', 0],
  ['cricoides', 'Cartílago aritenoides', 0],
  ['tronco tirocervical', 'Tronco tirocervical / tronco tirobicervicoescapular', 1],
  ['tronco tirobicervicoescapular', 'Tronco tirocervical / tronco tirobicervicoescapular', 1],
  ['tronco costocervical', 'Tronco tirocervical / tronco tirobicervicoescapular', 0],
  ['fosa pterigomaxilar', 'Fosa pterigopalatina; fosa pterigomaxilar', 1],
  ['vientre posterior', 'Músculo digástrico: vientre posterior', 1],
  ['vientre anterior', 'Músculo digástrico: vientre posterior', 0],
  ['Primer molar', 'Primer molar', 1],
  ['segundo molar', 'Primer molar', 0],
  ['Lámina de la vértebra', 'Lámina de la vértebra', 1],
  ['la lamina de la vertebra', 'Lámina de la vértebra', 1],
  ['lámina vertebra', 'Lámina de la vértebra', 1],
  ['Músculo largo del cuello', 'Músculo largo del cuello', 1],
  ['largo del cuello', 'Músculo largo del cuello', 1],
  ['corto del cuello', 'Músculo largo del cuello', 0],
  ['Arteria a nivel renal', 'Arteria a nivel renal', 1],
  ['a nivel renal', 'Arteria a nivel renal', 1],
  ['Vena cava superior', 'Vena cava superior', 1],
  ['vv. cavas superiores', 'Vena cava superior', 1],
  ['cava superior', 'Vena cava superior', 1],
  ['cava inferior', 'Vena cava superior', 0],
  ['Glándula sublingual', 'Glándula sublingual', 1],
  ['sublingual', 'Glándula sublingual', 1],
  ['submandibular', 'Glándula sublingual', 0],
  ['Ganglio cervical superior', 'Ganglio cervical superior', 1],
  ['ganglio cervical medio', 'Ganglio cervical superior', 0],
  ['Hueso cigomático', 'Hueso cigomático', 1],
  ['zigomatico', 'Hueso cigomático', 0.95],
  ['cigomatico', 'Hueso cigomático', 1],
  ['nervio optico', 'Nervio óptico (NC II)', 1],
  ['NC II', 'Nervio óptico (NC II)', 1],
  ['Arterias coronarias', 'Arterias coronarias', 1],
  ['aa. coronarias', 'Arterias coronarias', 1],
  ['coronaria', 'Arterias coronarias', 1],
];

/** The whole name with its parentheses or separators: El Rincón gave 0. */
const WHOLE_NAMES = [
  'Hueso cigomático (hueso malar)',
  'Punto nervioso del cuello (punto de Erb)',
  'Tronco tirocervical / tronco tirobicervicoescapular',
  'Fosa pterigopalatina; fosa pterigomaxilar',
  'Músculo digástrico: vientre posterior',
  'Nervio óptico (NC II)',
];

describe('checkAnswer', () => {
  it.each(CASES)('«%s» for «%s» scores %s', (written, name, score) => {
    expect(Math.round(checkAnswer(written, name) * 100) / 100).toBe(score);
  });

  it('accepts at least a hundred cases and turns down the pairs that name another structure', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(150);
    expect(CASES.filter(([, , s]) => isCorrect(s)).length).toBeGreaterThanOrEqual(90);
    for (const [written, name] of [
      ['interna', 'externa'],
      ['externa', 'interna'],
      ['medial', 'lateral'],
      ['lateral', 'medial'],
      ['mayor', 'menor'],
      ['menor', 'mayor'],
      ['superior', 'inferior'],
      ['anterior', 'posterior'],
      ['superficial', 'profundo'],
    ] as const) {
      expect(checkAnswer(`nervio ${written}`, `Nervio ${name}`)).toBe(0);
      expect(checkAnswer(`músculo pectoral ${written}`, `Músculo pectoral ${name}`)).toBe(0);
    }
    expect(checkAnswer('arteria facial', 'Vena facial')).toBe(0);
    expect(checkAnswer('vena facial', 'Arteria facial')).toBe(0);
  });

  it.each(WHOLE_NAMES)('accepts the whole name «%s»', (name) => {
    expect(checkAnswer(name, name)).toBe(1);
    expect(checkAnswer(name.toUpperCase(), name)).toBe(1);
  });

  it('counts as right from 0.9', () => {
    expect(CORRECT_SCORE).toBe(0.9);
    expect(isCorrect(0.95)).toBe(true);
    expect(isCorrect(0.89)).toBe(false);
  });
});

describe('slips a student makes writing fast', () => {
  it.each([
    ['nervio facila', 'Nervio facial', 0.95],
    ['radail', 'Nervio radial', 0.95],
    ['nervoi radial', 'Nervio radial', 0.95],
    ['arteria crotaida interna', 'Arteria carótida interna', 0.95],
    ['riaz superior del asa cervical', 'Raíz superior del asa cervical', 0.95],
    ['ra superior del asa cervical', 'Raíz superior del asa cervical', 0],
    ['fosa del cdoo', 'Fosa del codo', 0.95],
    ['fosa del codi', 'Fosa del codo', 0.95],
    ['arco del pei', 'Arco del pie', 0],
    ['raiz del plexo braquial', 'Raíces del plexo braquial', 1],
    ['raices superiores del asa cervical', 'Raíz superior del asa cervical', 1],
    ['nc vii', 'Nervio vestibulococlear, NC VIII', 0],
    ['nervio espinal c6', 'Nervio espinal C7', 0],
  ])('«%s» for «%s» scores %s', (written, name, score) => {
    expect(checkAnswer(written, name)).toBe(score);
  });

  it.each([
    ['ganglio cervical sup', 'Ganglio cervical superior'],
    ['n laringeo sup.', 'Nervio laríngeo superior'],
    ['a. circunfleja humeral post', 'Arteria circunfleja humeral posterior'],
    ['nervio pectoral lat', 'Nervio pectoral lateral'],
    ['a. carotida ext', 'Arteria carótida externa'],
    ['musc trapecio', 'Músculo trapecio'],
    ['lig coracoacromial', 'Ligamento coracoacromial'],
    ['ECM', 'Músculo esternocleidomastoideo'],
    ['vyi', 'Vena yugular interna'],
    ['esterno cleidomastoideo', 'Músculo esternocleidomastoideo'],
    ['esterno-cleido-mastoideo', 'Músculo esternocleidomastoideo'],
    ['tiro hioideo', 'Músculo tirohioideo'],
    ['nervio supra escapular', 'Nervio supraescapular'],
    ['arteriaaxilar', 'Arteria axilar'],
    ['rectolateral', 'Músculo recto lateral'],
    ['m. recto lateral ', 'Músculo recto lateral'],
  ])('takes the cut or the spacing of «%s» for «%s»', (written, name) => {
    expect(isCorrect(checkAnswer(written, name))).toBe(true);
  });

  it.each([
    ['ganglio cervical inf', 'Ganglio cervical superior'],
    ['vye', 'Vena yugular interna'],
    ['ecm', 'Arteria esternocleidomastoidea'],
    ['carotidaexterna', 'Arteria carótida interna'],
    ['carotida ex terna', 'Arteria carótida interna'],
    ['venaaxilar', 'Arteria axilar'],
    ['rectomedial', 'Músculo recto lateral'],
  ])('still turns down «%s» for «%s»', (written, name) => {
    expect(checkAnswer(written, name)).toBe(0);
  });

  it('keeps every station of the gymkana apart', () => {
    const names = [
      'Arteria radial',
      'Nervio radial',
      'Músculo subclavio',
      'Arteria subclavia',
      'Músculo esternotiroideo',
      'Músculo esternohioideo',
      'Músculo infraespinoso',
      'Músculo supraespinoso',
    ];
    const judge = (written: string, name: string) => judgeAnswer(written, name, names);
    expect(judge('arteria radail', 'Arteria radial').score).toBe(0.95);
    expect(judge('radail', 'Arteria radial')).toEqual({ score: 0, kinds: ['arteria', 'nervio'] });
    expect(judge('nervoi radial', 'Arteria radial').score).toBe(0);
    expect(judge('subclvaia', 'Músculo subclavio').score).toBe(0);
    expect(judge('esterno hioideo', 'Músculo esternotiroideo').score).toBe(0);
    expect(judge('esterno hioideo', 'Músculo esternohioideo').score).toBe(1);
    expect(judge('infra espinoso', 'Músculo supraespinoso').score).toBe(0);
    expect(judge('supra espinoso', 'Músculo supraespinoso').score).toBe(1);
    expect(checkAnswer('células no ciliadas', 'Células ciliadas', ['Células no ciliadas'])).toBe(0);
  });

  it('takes no figure’s letters for a word of the names', () => {
    const names = ['Seno medular (MS)', 'Núcleos de células sustentaculares (Sn)'];
    expect(checkAnswer('sno medular', names[0]!, names)).toBe(0.95);
  });

  it('takes no slip just as near a word that names another structure', () => {
    const names = [
      'Músculo abductor largo del pulgar',
      'Músculo aductor del pulgar',
      'Arteria faríngea ascendente',
      'Porción descendente del músculo trapecio',
      'Ulna',
      'Nervio ulnar',
      'Arteria ulnar',
    ];
    const judge = (written: string, name: string) => judgeAnswer(written, name, names);
    expect(judge('musculo adductor largo del pulgar', names[0]!).score).toBe(0);
    expect(judge('abuctor largo del pulgar', names[0]!).score).toBe(0);
    expect(judge('abductro largo del pulgar', names[0]!).score).toBe(0.95);
    expect(judge('arteria faringea escendente', names[2]!).score).toBe(0);
    expect(judge('arteria faringea ascendete', names[2]!).score).toBe(0.95);
    expect(judge('ulnr', 'Ulna')).toEqual({ score: 0, kinds: [] });
    expect(judge('ulma', 'Ulna').score).toBe(0.95);
    expect(judge('ulnr', 'Nervio ulnar')).toEqual({ score: 0, kinds: ['nervio', 'arteria'] });
    expect(judge('nervio ulnr', 'Nervio ulnar').score).toBe(0.95);
    expect(checkAnswer('medulaq', 'Médula', ['Médula', 'Seno medular'])).toBe(0.95);
  });
});

describe('the little words, written fast', () => {
  it.each([
    ['tendon dle musculo supraespinoso', 'Tendón del músculo supraespinoso'],
    ['cuello dee la escapula', 'Cuello de la escápula'],
    ['cara posterior de ls escapula', 'Cara posterior de la escápula'],
    ['cara posterior dela escapula', 'Cara posterior de la escápula'],
    ['tendondel musculo supraespinoso', 'Tendón del músculo supraespinoso'],
    ['cabeza delradio', 'Cabeza del radio'],
    ['flexor superficial delos dedos', 'Músculo flexor superficial de los dedos'],
    ['cuerpodela clavicula', 'Cuerpo de la clavícula'],
  ])('takes «%s» for «%s»', (written, name) => {
    expect(checkAnswer(written, name)).toBe(1);
  });

  it('takes out no word of the names, nor one at the start or the end', () => {
    expect(checkAnswer('cuello ala escapula', 'Cuello de la escápula')).toBe(1);
    expect(
      checkAnswer('cuello ala escapula', 'Cuello de la escápula', ['Ala de la escápula']),
    ).toBe(0);
    expect(checkAnswer('ala sacro', 'Sacro')).toBe(0);
    expect(checkAnswer('sacro ala', 'Sacro')).toBe(0);
    expect(checkAnswer('derecho', 'Recto')).toBe(0);
    expect(checkAnswer('nervio vago nc xi', 'Nervio vago, NC X')).toBe(0);
  });

  it('takes out no slip of a word of the names, however short, nor of «vena» or «seno»', () => {
    const artery = 'Rama superficial de la arteria cervical transversa';
    expect(checkAnswer('rama superficial de la ven cervical transversa', artery)).toBe(0);
    expect(checkAnswer('rama superficial de la ena cervical transversa', artery)).toBe(0);
    expect(checkAnswer('nervio del eno carotideo', 'Nervio del seno carotídeo')).toBe(0.95);
    const names = ['Células ciliadas', 'Células no ciliadas'];
    expect(checkAnswer('celulas nl ciliadas', names[0]!, names)).toBe(0);
    expect(checkAnswer('celulas on ciliadas', names[0]!, names)).toBe(0);
  });

  it('takes out «ed» even when a name has «red»: a word of three letters takes no slip', () => {
    const names = ['Red testicular', 'Músculo elevador de la escápula'];
    expect(checkAnswer('musculo elevador ed la escapula', names[1]!, names)).toBe(1);
  });
});

describe('the parts of a name', () => {
  it('keeps each part together, so the words of two structures cannot trade places', () => {
    const name = 'Proceso temporal del hueso cigomático';
    expect(checkAnswer('proceso temporal del hueso cigomatico', name)).toBe(1);
    expect(checkAnswer('temporal proceso del cigomatico hueso', name)).toBe(1);
    expect(checkAnswer('hueso cigomático, proceso temporal', name)).toBe(1);
    expect(checkAnswer('proceso temporal del cigomático', name)).toBe(1);
    expect(checkAnswer('proceso cigomático del hueso temporal', name)).toBe(0);
    expect(checkAnswer('hueso temporal, proceso cigomático', name)).toBe(0);
    expect(checkAnswer('proceso cigomatico temporal', name)).toBe(0);
  });

  it('matches a word repeated in two parts to the first one, whatever its number', () => {
    const name = 'Nervios digitales dorsales del nervio radial';
    expect(checkAnswer('nervio digital dorsal del nervio radial', name)).toBe(1);
    expect(
      checkAnswer(
        'arteria digital palmar de la arteria radial',
        'Arterias digitales palmares de la arteria radial',
      ),
    ).toBe(1);
    expect(checkAnswer('nervios digitales dorsales del nervio radial', name)).toBe(1);
  });
});

describe('generic words', () => {
  it('may leave out «ramo», «nervio»…, but the ones written have to be in the name', () => {
    const name = 'Ramo marginal mandibular del nervio facial';
    expect(checkAnswer('ramo marginal mandibular del facial', name)).toBe(1);
    expect(checkAnswer('marginal mandibular del nervio facial', name)).toBe(1);
    expect(checkAnswer('nervio marginal mandibular facial', name)).toBe(0);
    expect(checkAnswer('arteria marginal mandibular', name)).toBe(0);
    expect(checkAnswer('ramo facial', name)).toBe(0);
  });
});

describe('what a comma adds', () => {
  it.each([
    ['vena yugular interna', 'Vena yugular interna, reclinada'],
    ['yugular interna', 'Vena yugular interna, reclinada'],
    ['recto lateral', 'Músculo recto lateral, seccionado'],
    ['esplenio de la cabeza', 'Músculo esplenio de la cabeza, cortado y reclinado'],
    ['canal semicircular anterior', 'Canal semicircular anterior, abierto'],
    ['canino permanente inferior', 'Canino permanente inferior, en desarrollo'],
    ['trapecio', 'Músculo trapecio, borde cortado'],
    ['lengua', 'Lengua, vista desde la faringe'],
    [
      'ganglio cervical superior y tronco simpático',
      'Tronco simpático y ganglio cervical superior, desplazados hacia medial',
    ],
    ['cornete medio', 'Cornete medio, del etmoides'],
    ['foramen yugular', 'Foramen yugular, con los nervios glosofaríngeo, vago y accesorio'],
    ['nervio óptico', 'Nervio óptico, NC II'],
    ['NC II', 'Nervio óptico, NC II'],
    ['oftalmico', 'Nervio oftálmico, NC V1, seccionado y reclinado'],
    ['nervio suboccipital', 'Nervio suboccipital, C1'],
    ['nervio óptico, porción intracraneal', 'Nervio óptico, NC II, porción intracraneal'],
    ['nc ii porcion intracraneal', 'Nervio óptico, NC II, porción intracraneal'],
  ])('accepts «%s» for «%s»', (written, name) => {
    expect(checkAnswer(written, name)).toBe(1);
  });

  it.each([
    ['yugular externa', 'Vena yugular interna, reclinada'],
    ['recto medial', 'Músculo recto lateral, seccionado'],
    ['NC III', 'Nervio óptico, NC II'],
    ['C1', 'Nervio suboccipital, C1'],
    ['nervio óptico', 'Nervio óptico, NC II, porción intracraneal'],
    ['nervio óptico, porción intraorbitaria', 'Nervio óptico, NC II, porción intracraneal'],
    ['esternocleidomastoideo', 'Músculo esternocleidomastoideo, cabeza clavicular'],
    ['nervio supraorbitario', 'Nervio supraorbitario, ramo lateral'],
    ['párpado superior', 'Párpado superior, tarso superior'],
    ['vago y accesorio', 'Foramen yugular, con los nervios glosofaríngeo, vago y accesorio'],
  ])(
    'turns down «%s» for «%s»: what is left after the comma is part of the structure',
    (written, name) => {
      expect(checkAnswer(written, name)).toBe(0);
    },
  );
});

describe('the other stations', () => {
  const others = [
    'Músculo esternohioideo',
    'Músculo esternotiroideo',
    'Glándula tiroides',
    'Coroides',
    'Maxilar',
    'Seno maxilar',
    'Arteria maxilar',
    'Mandíbula',
    'Rama de la mandíbula',
    'Arteria facial',
    'Nervio facial',
    'Hueso nasal',
    'Huesos nasales',
    'Músculo recto lateral',
    'Músculo recto lateral, seccionado',
  ];

  it.each([
    ['esternotiroideo', 'Músculo esternohioideo'],
    ['músculo esternotiroideo', 'Músculo esternohioideo'],
    ['coroides', 'Glándula tiroides'],
  ])('«%s» names another structure than «%s», with or without its station', (written, name) => {
    expect(checkAnswer(written, name)).toBe(0);
    expect(checkAnswer(written, name, others)).toBe(0);
  });

  it.each([
    ['maxilar', 'Seno maxilar'],
    ['maxilar', 'Arteria maxilar'],
    ['mandíbula', 'Rama de la mandíbula'],
  ])('«%s» names another station better than «%s»', (written, name) => {
    expect(checkAnswer(written, name)).toBeGreaterThanOrEqual(CORRECT_SCORE);
    expect(checkAnswer(written, name, others)).toBe(0);
  });

  it.each([
    ['esternohiodeo', 'Músculo esternohioideo', 0.95],
    ['tiroides', 'Glándula tiroides', 1],
    ['seno maxilar', 'Seno maxilar', 1],
    ['a. maxilar', 'Arteria maxilar', 1],
    ['a maxilar', 'Arteria maxilar', 1],
    ['rama mandibula', 'Rama de la mandíbula', 1],
    ['arteria facial', 'Arteria facial', 1],
    ['n. facial', 'Nervio facial', 1],
    ['huesos nasales', 'Hueso nasal', 1],
    ['recto lateral', 'Músculo recto lateral, seccionado', 1],
  ])('still takes «%s» for «%s», which no other station names better', (written, name, score) => {
    expect(checkAnswer(written, name, others)).toBe(score);
  });

  it('wants the generic word when another station has the same name without it', () => {
    expect(checkAnswer('facial', 'Arteria facial')).toBe(1);
    expect(checkAnswer('facial', 'Arteria facial', others)).toBe(0);
    expect(checkAnswer('facial', 'Nervio facial', others)).toBe(0);
  });
});

describe('another structure of the gymkana', () => {
  const others = [
    'Músculo subclavio',
    'Músculo subclavio, reclinado',
    'Arteria subclavia',
    'Vena subclavia',
    'Vena subclavia, seccionada',
    'Tibia',
    'Músculo tibial anterior',
    'Nervio tibial',
    'Cabeza de la tibia',
    'Músculo esternotiroideo',
    'Músculo esternohioideo',
    'Hueso piramidal',
    'Músculo piramidal',
    'Músculo esternocleidomastoideo, reclinado',
    'Músculo esternocleidomastoideo, seccionado y reclinado',
    'Arteria esternocleidomastoidea',
    'Músculo supraespinoso',
    'Tendón del músculo supraespinoso',
    'Vaina carotídea',
    'Arteria carótida común',
    'Hueso cigomático (hueso malar)',
    'Hueso malar',
  ];

  it.each([
    ['subclavia', 'Músculo subclavio'],
    ['subclavia', 'Músculo subclavio, reclinado'],
    ['subclavio', 'Arteria subclavia'],
    ['subclavia', 'Arteria subclavia'],
    ['subclavia', 'Vena subclavia'],
    ['sbclavia', 'Arteria subclavia'],
    ['tibial', 'Tibia'],
    ['esternohioideo', 'Músculo esternotiroideo'],
    ['esternotiroideo', 'Músculo esternohioideo'],
    ['piramidal', 'Músculo piramidal'],
    ['piramidal', 'Hueso piramidal'],
    ['esternocleidomastoideo', 'Arteria esternocleidomastoidea'],
    ['supraespinoso', 'Tendón del músculo supraespinoso'],
  ])('turns down «%s» for «%s»: it names another station as well or better', (written, name) => {
    expect(checkAnswer(written, name, others)).toBe(0);
  });

  it.each([
    ['subclavio', 'Músculo subclavio', 1],
    ['músculo subclavio', 'Músculo subclavio, reclinado', 1],
    ['arteria subclavia', 'Arteria subclavia', 1],
    ['v. subclavia', 'Vena subclavia, seccionada', 1],
    ['tibia', 'Tibia', 1],
    ['nervio tibial', 'Nervio tibial', 1],
    ['cabeza tibial', 'Cabeza de la tibia', 0.95],
    ['hueso piramidal', 'Hueso piramidal', 1],
    ['músculo piramidal', 'Músculo piramidal', 1],
    ['esternocleidomastoideo', 'Músculo esternocleidomastoideo, reclinado', 1],
    ['eternocleidomastoideo', 'Músculo esternocleidomastoideo, reclinado', 0.95],
    ['arteria esternocleidomastoidea', 'Arteria esternocleidomastoidea', 1],
    ['supraespinoso', 'Músculo supraespinoso', 1],
    ['tendón del supraespinoso', 'Tendón del músculo supraespinoso', 1],
    ['vaina carotida', 'Vaina carotídea', 0.95],
    ['malar', 'Hueso cigomático (hueso malar)', 1],
  ])('takes «%s» for «%s»', (written, name, score) => {
    expect(checkAnswer(written, name, others)).toBe(score);
  });

  it('takes no word of another name as a slip, unless it is of the same root among other words', () => {
    const muscle = [
      'Músculo esternotiroideo',
      'Ramo del asa cervical para el músculo esternohioideo',
    ];
    expect(checkAnswer('esternohioideo', 'Músculo esternotiroideo')).toBe(0);
    expect(checkAnswer('esternohioideo', 'Músculo esternotiroideo', muscle)).toBe(0);
    expect(checkAnswer('tibial', 'Tibia', ['Tibia', 'Músculo tibial anterior'])).toBe(0);
    expect(
      checkAnswer('croides', 'Glándula tiroides', ['Glándula tiroides', 'Arteria de la coroides']),
    ).toBe(0);
    expect(checkAnswer('aductor largo del pulgar', 'Músculo abductor largo del pulgar')).toBe(0);
  });
});

describe('an anatomical word that no station has', () => {
  const others = [
    'Arteria axilar',
    'Vena axilar',
    'Músculo braquial',
    'Nervio hipogloso',
    'Ligamento conoideo',
  ];

  it.each([
    ['arteria maxilar', 'Arteria axilar'],
    ['vena maxilar', 'Vena axilar'],
    ['músculo traqueal', 'Músculo braquial'],
    ['nervio hiogloso', 'Nervio hipogloso'],
    ['ligamento coroides', 'Ligamento conoideo'],
    ['coroides', 'Ligamento conoideo'],
    ['coroideo', 'Coroides'],
    ['piramide', 'Hueso piramidal'],
  ])('is no slip: «%s» is not «%s»', (written, name) => {
    expect(checkAnswer(written, name, others)).toBe(0);
  });

  it('still takes a word of another station for that one when the anatomical words do not know it', () => {
    expect(checkAnswer('nervio korto', 'Nervio korvo')).toBe(0.95);
    expect(checkAnswer('nervio korto', 'Nervio korvo', ['Nervio korvo', 'Nervio korto'])).toBe(0);
  });

  it.each([
    ['arteria axiliar', 'Arteria axilar', 0.95],
    ['arteria radical', 'Arteria radial', 0.95],
    ['vaina carotida', 'Vaina carotídea', 0.95],
    ['glandula lagrimal', 'Glándula lacrimal', 0.95],
    ['musculo pectoral major', 'Músculo pectoral mayor', 0.95],
    ['musculo adductor largo', 'Músculo aductor largo', 0.95],
    ['nervio abducens', 'Nervio abducente', 0.95],
    ['sella turca', 'Silla turca', 0.95],
    ['tejido conectivo aerolar', 'Tejido conectivo areolar', 0.95],
    ['hasta anterior', 'Asta anterior', 0.95],
    ['musculo extensor lago del pulgar', 'Músculo extensor largo del pulgar', 0.95],
    ['menisco mesial', 'Menisco medial', 0.95],
    ['sesamoide', 'Hueso sesamoideo', 0.95],
  ])('leaves a slip or another spelling as it was: «%s» for «%s»', (written, name, score) => {
    expect(checkAnswer(written, name, others)).toBe(score);
  });
});

describe('an answer that does not say what it is', () => {
  const NAMES = [
    'Arteria axilar',
    'Vena axilar',
    'Nervio axilar',
    'Músculo subclavio',
    'Arteria subclavia',
    'Vena subclavia',
    'Músculo flexor radial del carpo',
    'Tendón del músculo flexor radial del carpo',
    'Músculo piramidal',
    'Hueso piramidal (hueso triquetro)',
    'Rama profunda del nervio radial',
    'Rama profunda de la arteria radial',
    'Tibia',
    'Músculo tibial anterior',
    'Músculo esternotiroideo',
    'Músculo esternohioideo',
  ];
  const judge = (written: string, name: string) => judgeAnswer(written, name, NAMES);

  it('is wrong, and says the kinds it could be, the station’s first', () => {
    expect(judge('axilar', 'Arteria axilar')).toEqual({
      score: 0,
      kinds: ['arteria', 'vena', 'nervio'],
    });
    expect(judge('axilar', 'Nervio axilar').kinds).toEqual(['nervio', 'arteria', 'vena']);
    expect(judge('subclavia', 'Vena subclavia').kinds).toEqual(['vena', 'arteria']);
    expect(judge('piramidal', 'Hueso piramidal (hueso triquetro)').kinds).toEqual([
      'hueso',
      'músculo',
    ]);
    expect(judge('axilr', 'Arteria axilar').kinds).toEqual(['arteria', 'vena', 'nervio']);
  });

  it('says the word that tells the stations apart, not one they share', () => {
    expect(judge('flexor radial del carpo', 'Tendón del músculo flexor radial del carpo')).toEqual({
      score: 0,
      kinds: ['tendón', 'músculo'],
    });
    expect(judge('rama profunda radial', 'Rama profunda del nervio radial').kinds).toEqual([
      'nervio',
      'arteria',
    ]);
  });

  it('says nothing when the answer is right, or names another structure', () => {
    expect(judge('arteria axilar', 'Arteria axilar')).toEqual({ score: 1, kinds: [] });
    expect(judge('flexor radial del carpo', 'Músculo flexor radial del carpo').kinds).toEqual([]);
    expect(judge('subclavia', 'Músculo subclavio')).toEqual({ score: 0, kinds: [] });
    expect(judge('subclavio', 'Arteria subclavia')).toEqual({ score: 0, kinds: [] });
    expect(judge('vena axilar', 'Arteria axilar')).toEqual({ score: 0, kinds: [] });
    expect(judge('tibial', 'Tibia')).toEqual({ score: 0, kinds: [] });
    expect(judge('esternohioideo', 'Músculo esternotiroideo')).toEqual({ score: 0, kinds: [] });
    expect(judge('', 'Arteria axilar')).toEqual({ score: 0, kinds: [] });
    expect(judgeAnswer('axilar', 'Arteria axilar')).toEqual({ score: 1, kinds: [] });
  });

  it('names a kind once, and only the ones the stations need', () => {
    const names = [
      'Arteria y vena faciales',
      'Arteria facial',
      'Venas faciales',
      'Nervio facial',
      'Tendón del músculo lumbrical',
      'Músculo lumbrical',
      'Músculos lumbricales',
      'Arteria lumbrical (arteria lumbrical)',
      'Músculo trapecio',
      'Trapecio',
      'M. romboides',
      'Romboides',
    ];
    const kinds = (written: string, name: string) => judgeAnswer(written, name, names).kinds;
    expect(kinds('faciales', 'Arteria y vena faciales')).toEqual(['arteria y vena', 'nervio']);
    expect(kinds('lumbrical', 'Tendón del músculo lumbrical')).toEqual([
      'tendón',
      'músculo',
      'arteria',
    ]);
    expect(kinds('trapecio', 'Músculo trapecio')).toEqual(['músculo']);
    expect(kinds('romboides', 'M. romboides')).toEqual(['músculo']);
    expect(judgeAnswer('piramidal', 'Hueso piramidal', ['M. piramidal']).kinds).toEqual([
      'hueso',
      'músculo',
    ]);
    expect(judgeAnswer('axilar', 'A. axilar', ['V. axilar']).kinds).toEqual(['arteria', 'vena']);
    expect(judgeAnswer('romboides', 'M romboides', ['Romboides']).kinds).toEqual(['músculo']);
  });

  it('says nothing when the answer names another station whole, its kind included', () => {
    const names = [
      'Tendón del músculo flexor radial del carpo',
      'Músculo flexor radial del carpo',
      'Nervio del seno carotídeo',
      'Seno carotídeo',
      'Arteria y vena faciales',
      'Venas faciales',
    ];
    const judged = (written: string, name: string) => judgeAnswer(written, name, names);
    expect(judged('músculo flexor radial del carpo', names[0]!)).toEqual({ score: 0, kinds: [] });
    expect(judged('seno carotídeo', names[2]!)).toEqual({ score: 0, kinds: [] });
    expect(judged('vena facial', names[4]!)).toEqual({ score: 0, kinds: [] });
    expect(judged('flexor radial del carpo', names[0]!).kinds).toEqual(['tendón', 'músculo']);
  });

  it('says nothing when the answer ties another station without leaving a word out', () => {
    const names = ['Surco carpal', 'Surco tarpal'];
    expect(judgeAnswer('surco sarpal', 'Surco carpal', names)).toEqual({ score: 0, kinds: [] });
  });

  it('with a leading «a», tells the reading that fits', () => {
    expect(judge('a axilar', 'Arteria axilar')).toEqual({ score: 1, kinds: [] });
    expect(judge('a subclavia', 'Vena subclavia').kinds).toEqual([]);
    expect(judge('a. axilar', 'Vena axilar').kinds).toEqual([]);
    expect(judge('a axilar', 'Vena axilar').kinds).toEqual([]);
    expect(judge('a tibial', 'Músculo tibial anterior').kinds).toEqual([]);
    expect(judgeAnswer('a axilar', 'Vena axilar', ['Nervio axilar']).kinds).toEqual([
      'vena',
      'nervio',
    ]);
  });
});

describe('normalize', () => {
  it('spells out the abbreviations, drops accents and the little words', () => {
    expect(normalize('M. Recto  lateral')).toEqual(['musculo', 'recto', 'lateral']);
    expect(normalize('mm.suprahioideos')).toEqual(['musculos', 'suprahioideos']);
    expect(normalize('n facial')).toEqual(['nervio', 'facial']);
    expect(normalize('a nivel renal')).toEqual(['nivel', 'renal']);
    expect(normalize('v')).toEqual(['v']);
    expect(normalize('Ligamento de la cabeza del fémur')).toEqual(['ligamento', 'cabeza', 'femur']);
    expect(normalize('constructor nasal')).toEqual(['constructor', 'nasal']);
    expect(normalize('  ')).toEqual([]);
  });
});

describe('alternatives', () => {
  it('splits on «/», «;», «:» and «o», and keeps the synonyms but not a figure’s letters', () => {
    expect(alternatives('Notocorda (N)')).toEqual([['notocorda']]);
    expect(alternatives('Mesodermo somítico o paraxial')).toEqual([
      ['mesodermo', 'somitico', 'o', 'paraxial'],
      ['mesodermo', 'somitico'],
      ['mesodermo', 'paraxial'],
    ]);
    expect(alternatives('Macrófago o célula de Hofbauer')).toEqual([
      ['macrofago', 'o', 'celula', 'hofbauer'],
      ['macrofago'],
      ['celula', 'hofbauer'],
    ]);
    expect(alternatives('Hueso cigomático (hueso malar, malar)')).toEqual([
      ['hueso', 'cigomatico'],
      ['hueso', 'malar'],
      ['malar'],
    ]);
    expect(alternatives('Blanco o gris')).toEqual([['blanco', 'o', 'gris'], ['blanco'], ['gris']]);
    expect(alternatives('()')).toEqual([]);
  });

  it('adds the name without what a comma says of the dissection, and a cranial nerve by its number', () => {
    expect(alternatives('Glándula tiroides, reclinada')).toEqual([
      ['glandula', 'tiroides', 'reclinada'],
      ['glandula', 'tiroides'],
    ]);
    expect(alternatives('Nervio troclear, NC IV, porción intracraneal')).toEqual([
      ['nervio', 'troclear', 'nc', 'iv', 'porcion', 'intracraneal'],
      ['nervio', 'troclear', 'porcion', 'intracraneal'],
      ['nc', 'iv', 'porcion', 'intracraneal'],
    ]);
    expect(alternatives('Bulbo ocular, esclera y retina')).toEqual([
      ['bulbo', 'ocular', 'esclera', 'retina'],
    ]);
  });
});
