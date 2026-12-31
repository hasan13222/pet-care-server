import { NextFunction, Request, Response } from 'express';
import { ZodObject } from 'zod';

export const validateRequest = (schema: ZodObject) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Keep only the fields the schema knows, so no others reach a controller.
      const { body } = await schema.parseAsync({ body: req.body });
      req.body = body;

      next();
    } catch (err) {
      next(err);
    }
  };
};
