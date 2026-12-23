////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Textarea, TextInput, type TextInputProps } from '@mantine/core';
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useOneStep } from './useOneStep';
////////////////////////////////////////////////////////////////////////////////////////??

type Props = Pick<TextInputProps, 'label' | 'description' | 'maxLength' | 'disabled'> & {
  value: string;
  /** What is wrong with it, if anything. It is not kept then, and is what it was before once the focus leaves. */
  problem?: (words: string) => string | null;
  onWords: (words: string, isNew: boolean) => void;
  /** Of several lines. */
  rows?: number;
};

/** Words that change something as they are typed. */
const WordsField = ({ value, problem, onWords, rows, ...shown }: Props) => {
  const [typed, setTyped] = useState<string | null>(null);
  const step = useOneStep();
  const wrong = typed === null ? null : (problem?.(typed) ?? null);

  const field = {
    ...shown,
    size: 'xs',
    value: typed ?? value,
    error: wrong,
    onChange: (event: { currentTarget: { value: string } }) => {
      const words = event.currentTarget.value;
      setTyped(words);
      if (!problem?.(words)) onWords(words, step.isNew());
    },
    onBlur: () => {
      setTyped(null);
      step.onBlur();
    },
  };
  return rows ? <Textarea {...field} autosize minRows={rows} maxRows={rows * 3} /> : <TextInput {...field} />;
};

export default WordsField;
