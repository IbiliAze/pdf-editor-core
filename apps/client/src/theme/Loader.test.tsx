////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Loader } from '@mantine/core';
import { screen } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../test/harness';
////////////////////////////////////////////////////////////////////////////////////////??

it('draws every loader as dots, keeping its label', () => {
  renderApp(
    <>
      <Loader aria-label="Loading" />
      <Loader type="dots" aria-label="Dots" />
    </>,
  );

  const loader = screen.getByLabelText('Loading');
  expect(loader.children).toHaveLength(3);
  expect(loader.className).toBe(screen.getByLabelText('Dots').className);
});
