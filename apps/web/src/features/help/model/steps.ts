// The three steps to use the site, shown on the help page.
import { keys } from '../../../shared/ui/keys';

export const STEPS = [
  {
    title: 'Entra con tu cuenta de la U',
    text: 'Usa «Entrar con Google» y elige tu cuenta @ug.uchile.cl. No hay contraseñas nuevas que recordar.',
  },
  {
    title: 'Elige semestre y ramo',
    text: 'En el inicio están los semestres y sus ramos. Cada ramo con material tiene sus certámenes y, dentro, sus clases y seminarios.',
  },
  {
    title: 'Lee, busca y estudia',
    text: `Busca con ${keys('Ctrl+K')} desde cualquier página. En los ramos con tarjetas, «Estudiar» te muestra las que tocan hoy, y tu avance se guarda solo.`,
  },
];
