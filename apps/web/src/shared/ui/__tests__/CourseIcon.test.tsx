// Tests the icon and the color a course keeps from its emoji, with a book for a course that has none or an unknown one.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CourseIcon, courseChip } from '../CourseIcon';

describe('the course’s icon', () => {
  it('has the color of its emoji, with or without the variation selector', () => {
    expect(courseChip('🫁')).toContain('rose');
    expect(courseChip('🫁\uFE0F')).toBe(courseChip('🫁'));
    expect(courseChip('🫁')).not.toBe(courseChip('🏛'));
  });

  it('is a gray book when the course has no emoji or the emoji is not known', () => {
    expect(courseChip(undefined)).toContain('slate');
    expect(courseChip('🙂')).toBe(courseChip(undefined));
  });

  it('is drawn hidden from the screen reader, in its color and with the class it is given', () => {
    const { container } = render(<CourseIcon emoji="🫁" className="size-8" />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveClass('text-rose-600', 'size-8');
    const fallback = render(<CourseIcon emoji={undefined} />).container.querySelector('svg')!;
    expect(fallback).toHaveClass('size-4');
  });
});
