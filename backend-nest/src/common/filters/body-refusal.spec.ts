import { bodyRefusal } from './body-refusal';

const parserError = (fields: object) => Object.assign(new Error('text'), fields);

describe('bodyRefusal', () => {
	it.each([400, 413, 415])('keeps the status %i of the parser', (status) => {
		expect(bodyRefusal(parserError({ expose: true, status }))).toEqual({ status, message: 'text' });
	});

	it('calls half of an emoji a fault of the sender', () => {
		expect(bodyRefusal(new URIError('URI malformed'))).toMatchObject({ status: 400 });
	});

	it.each([
		['an error that is not for the sender', parserError({ expose: false, status: 400 })],
		['an error that only has a status', parserError({ status: 404 })],
		['a fault of the server', parserError({ expose: true, status: 500 })],
		['a status that is not a number', parserError({ expose: true, status: '400' })],
		['an ordinary error', new Error('text')],
		['not an error', { expose: true, status: 400 }],
		['nothing', null],
	])('leaves %s to the others', (_name, err) => {
		expect(bodyRefusal(err)).toBeUndefined();
	});
});
