import { useState } from 'react';
import { FileText } from 'lucide-react';
import { toast } from 'react-toastify';
import { openAgreementDocument } from '../../utils/agreementDocument';
import { Button } from '../common/Button';

export const AgreementButton = ({ document }) => {
  const [isOpening, setIsOpening] = useState(false);

  const handleClick = async () => {
    setIsOpening(true);
    try {
      await openAgreementDocument(document);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <Button variant="outline" onClick={handleClick} disabled={isOpening}>
      <FileText className="mr-2 h-4 w-4" aria-hidden />
      {isOpening ? 'Opening…' : 'View Agreement'}
    </Button>
  );
};
