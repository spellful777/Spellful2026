import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { SparkByline } from './SparkByline';
import { OriginalSparkCard } from './SparkMediaGallery';
import { officialAccountLabel } from './OfficialAccountBadge';

it.each([true, false])('keeps official status attached to the correct author in a reshare (%s)', official => {
  render(<MemoryRouter>
    <section aria-label="Resharer"><SparkByline author={{
      authorName: 'Spellful', authorUsername: 'spellful', authorImage: null, authorOfficial: official,
    }} createdAt={null} /></section>
    <section aria-label="Original"><OriginalSparkCard spark={{
      id: 27, title: 'Moon ritual', authorName: 'Spellful', authorOfficial: !official,
      imageUrl: null, sparkMedia: null,
    }} /></section>
  </MemoryRouter>);
  const marked = official ? 'Resharer' : 'Original';
  const unmarked = official ? 'Original' : 'Resharer';
  expect(within(screen.getByRole('region', {name: marked})).getByRole('img', {name: officialAccountLabel})).toBeVisible();
  expect(within(screen.getByRole('region', {name: unmarked})).queryByRole('img', {name: officialAccountLabel})).toBeNull();
});
