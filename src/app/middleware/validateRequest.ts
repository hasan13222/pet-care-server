import { NextFunction, Request, Response } from 'express';
import { AnyZodObject } from 'zod';

export const validateRequest = (schema: AnyZodObject) => {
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
